import { Inject, Injectable, Logger } from '@nestjs/common';
import type {
  appointmentListQuerySchema,
  confirmAppointmentSchema,
  createAppointmentSchema,
  requestAppointmentSchema,
} from '@nanak-flow/shared';
import type { z } from 'zod';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  ConflictError,
  DomainValidationError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import type { AppointmentStatus, Prisma } from '../../generated/prisma/client.js';
import { EmailService } from '../../notifications/email/email.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RealtimeEvent, rooms } from '../../realtime/realtime.events.js';
import { RealtimeService } from '../../realtime/realtime.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

type CreateInput = z.output<typeof createAppointmentSchema>;
type ListQuery = z.output<typeof appointmentListQuerySchema>;
type RequestInput = z.output<typeof requestAppointmentSchema>;
type ConfirmInput = z.output<typeof confirmAppointmentSchema>;

/** Statuses that still hold a doctor's slot. */
const ACTIVE_STATUSES: AppointmentStatus[] = ['REQUESTED', 'SCHEDULED', 'CHECKED_IN'];

/** Allowed moves through the appointment lifecycle. Check-in has its own endpoint. */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  REQUESTED: ['CANCELLED'],
  SCHEDULED: ['CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

const listSelect = {
  id: true,
  scheduledAt: true,
  durationMin: true,
  status: true,
  reason: true,
  checkedInAt: true,
  encounterId: true,
  patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
  doctor: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
} satisfies Prisma.AppointmentSelect;

/** Formats an instant in the hospital's timezone, e.g. "Mon 2 Dec 2026, 10:30". */
export function formatWhen(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')} ${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')}`;
}

/** UTC bounds of a calendar day (YYYY-MM-DD), defaulting to today. */
export function dayBounds(date?: string): { gte: Date; lt: Date } {
  const start = date ? new Date(`${date}T00:00:00.000Z`) : new Date();
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { gte: start, lt: end };
}

/**
 * Scheduling, the reception queue and patient appointment requests. Every query
 * is pinned to the session hospital; doctors only ever see their own list.
 */
@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
    private readonly email: EmailService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Departments and active doctors, for booking forms. Names and ids only. */
  async directory(user: AuthenticatedUser) {
    const hospitalId = this.access.requireHospital(user);
    const [departments, doctors] = await Promise.all([
      this.prisma.department.findMany({
        where: { hospitalId },
        select: { id: true, name: true, code: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.staffMembership.findMany({
        where: { hospitalId, role: 'DOCTOR', isActive: true },
        select: { userId: true, title: true, departmentId: true, user: { select: { name: true } } },
        orderBy: { user: { name: 'asc' } },
      }),
    ]);
    return {
      departments,
      doctors: doctors.map((d) => ({
        id: d.userId,
        name: d.user.name,
        title: d.title,
        departmentId: d.departmentId,
      })),
    };
  }

  async create(user: AuthenticatedUser, input: CreateInput) {
    const hospitalId = this.access.requireHospital(user);
    const patient = await this.access.getPatientInScope(user, input.patientId);
    await this.assertDoctorAndDepartment(hospitalId, input.doctorId, input.departmentId);
    const scheduledAt = new Date(input.scheduledAt);
    this.assertFuture(scheduledAt);
    await this.assertSlotFree(hospitalId, input.doctorId, scheduledAt, input.durationMin);

    const appointment = await this.prisma.$transaction(async (tx) => {
      const row = await tx.appointment.create({
        data: {
          hospitalId,
          patientId: patient.id,
          doctorId: input.doctorId,
          departmentId: input.departmentId,
          scheduledAt,
          durationMin: input.durationMin,
          reason: input.reason,
          status: 'SCHEDULED',
        },
        select: { id: true, scheduledAt: true, status: true },
      });
      await this.audit.record(
        {
          actor: user,
          action: 'appointment.create',
          resourceType: 'appointment',
          resourceId: row.id,
          patientId: patient.id,
        },
        tx,
      );
      return row;
    });

    this.emitQueue(hospitalId, appointment.id, input.doctorId);
    await this.notifyPatient(hospitalId, patient.userId, 'Your appointment is booked');
    await this.sendEmail('confirmed', hospitalId, patient, appointment.id, scheduledAt);
    return appointment;
  }

  async list(user: AuthenticatedUser, query: ListQuery) {
    const hospitalId = this.access.requireHospital(user);
    const where: Prisma.AppointmentWhereInput = {
      hospitalId,
      scheduledAt: dayBounds(query.date),
      doctorId: user.role === 'DOCTOR' ? user.id : query.doctorId,
      departmentId: query.departmentId,
      status: query.status,
      patient: { deletedAt: null },
    };
    const rows = await this.prisma.appointment.findMany({
      where,
      select: listSelect,
      orderBy: { scheduledAt: 'asc' },
      take: 500,
    });
    await this.audit.recordSafely({
      actor: user,
      action: 'appointment.list',
      resourceType: 'appointment',
      metadata: { count: rows.length, date: query.date ?? 'today' },
    });
    return rows;
  }

  /** Arrival at reception: opens the outpatient encounter and puts the patient in the queue. */
  async checkIn(user: AuthenticatedUser, id: string) {
    const hospitalId = this.access.requireHospital(user);
    const appointment = await this.findInScope(hospitalId, id);
    if (appointment.status !== 'SCHEDULED') {
      throw new DomainValidationError(`Only scheduled appointments can be checked in`, {
        status: appointment.status,
      });
    }
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const encounter = await tx.encounter.create({
        data: {
          hospitalId,
          patientId: appointment.patientId,
          departmentId: appointment.departmentId,
          attendingId: appointment.doctorId,
          type: 'OUTPATIENT',
          status: 'CHECKED_IN',
          chiefComplaint: appointment.reason,
          startedAt: now,
        },
        select: { id: true },
      });
      // Guarded update: a concurrent check-in finds no SCHEDULED row and fails the transaction.
      const updated = await tx.appointment.updateMany({
        where: { id, hospitalId, status: 'SCHEDULED' },
        data: { status: 'CHECKED_IN', checkedInAt: now, encounterId: encounter.id },
      });
      if (updated.count !== 1) throw new ConflictError('The appointment was updated by someone else');
      await this.audit.record(
        {
          actor: user,
          action: 'appointment.check_in',
          resourceType: 'appointment',
          resourceId: id,
          patientId: appointment.patientId,
          metadata: { encounterId: encounter.id },
        },
        tx,
      );
      return { id, status: 'CHECKED_IN' as const, checkedInAt: now, encounterId: encounter.id };
    });
    this.emitQueue(hospitalId, id, appointment.doctorId);
    return result;
  }

  async updateStatus(user: AuthenticatedUser, id: string, status: AppointmentStatus) {
    const hospitalId = this.access.requireHospital(user);
    const appointment = await this.findInScope(hospitalId, id);
    if (user.role === 'DOCTOR' && appointment.doctorId !== user.id) throw new NotFoundError('Appointment');
    if (!APPOINTMENT_TRANSITIONS[appointment.status].includes(status)) {
      throw new DomainValidationError(`Cannot move an appointment from ${appointment.status} to ${status}`, {
        from: appointment.status,
        to: status,
      });
    }
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.appointment.updateMany({
        where: { id, hospitalId, status: appointment.status },
        data: { status },
      });
      if (updated.count !== 1) throw new ConflictError('The appointment was updated by someone else');
      if (status === 'COMPLETED' && appointment.encounterId) {
        await tx.encounter.updateMany({
          where: { id: appointment.encounterId, status: { in: ['CHECKED_IN', 'IN_PROGRESS'] } },
          data: { status: 'COMPLETED', endedAt: new Date() },
        });
      }
      await this.audit.record(
        {
          actor: user,
          action: 'appointment.status',
          resourceType: 'appointment',
          resourceId: id,
          patientId: appointment.patientId,
          metadata: { from: appointment.status, to: status },
        },
        tx,
      );
    });
    this.emitQueue(hospitalId, id, appointment.doctorId);
    if (status === 'CANCELLED') {
      const patient = await this.prisma.patient.findUnique({
        where: { id: appointment.patientId },
        select: { id: true, firstName: true, email: true, userId: true },
      });
      if (patient) {
        await this.notifyPatient(hospitalId, patient.userId, 'An appointment was cancelled');
        await this.sendEmail('cancelled', hospitalId, patient, id, appointment.scheduledAt);
      }
    }
    return { id, status };
  }

  /** Reception confirms a patient's request, optionally moving the doctor or time. */
  async confirm(user: AuthenticatedUser, id: string, input: ConfirmInput) {
    const hospitalId = this.access.requireHospital(user);
    const appointment = await this.findInScope(hospitalId, id);
    if (appointment.status !== 'REQUESTED') {
      throw new DomainValidationError('Only requested appointments can be confirmed', {
        status: appointment.status,
      });
    }
    const doctorId = input.doctorId ?? appointment.doctorId;
    const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : appointment.scheduledAt;
    if (input.doctorId) await this.assertDoctorAndDepartment(hospitalId, doctorId, appointment.departmentId);
    this.assertFuture(scheduledAt);
    await this.assertSlotFree(hospitalId, doctorId, scheduledAt, appointment.durationMin, id);

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.appointment.updateMany({
        where: { id, hospitalId, status: 'REQUESTED' },
        data: { status: 'SCHEDULED', doctorId, scheduledAt },
      });
      if (updated.count !== 1) throw new ConflictError('The appointment was updated by someone else');
      await this.audit.record(
        {
          actor: user,
          action: 'appointment.confirm',
          resourceType: 'appointment',
          resourceId: id,
          patientId: appointment.patientId,
          metadata: { moved: Boolean(input.scheduledAt || input.doctorId) },
        },
        tx,
      );
    });
    this.emitQueue(hospitalId, id, doctorId);
    const patient = await this.prisma.patient.findUnique({
      where: { id: appointment.patientId },
      select: { id: true, firstName: true, email: true, userId: true },
    });
    if (patient) {
      await this.notifyPatient(hospitalId, patient.userId, 'Your appointment is confirmed');
      await this.sendEmail('confirmed', hospitalId, patient, id, scheduledAt);
    }
    return { id, status: 'SCHEDULED' as const, doctorId, scheduledAt };
  }

  // ---------------------------------------------------------------------------
  // Patient portal
  // ---------------------------------------------------------------------------

  async listMine(user: AuthenticatedUser) {
    const { patientId, hospitalId } = this.access.requirePatientSelf(user);
    const rows = await this.prisma.appointment.findMany({
      where: { hospitalId, patientId },
      select: {
        id: true,
        scheduledAt: true,
        durationMin: true,
        status: true,
        reason: true,
        doctor: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
      },
      orderBy: { scheduledAt: 'desc' },
      take: 100,
    });
    await this.audit.recordSafely({
      actor: user,
      action: 'appointment.list_self',
      resourceType: 'appointment',
      patientId,
    });
    return rows;
  }

  async request(user: AuthenticatedUser, input: RequestInput) {
    const { patientId, hospitalId } = this.access.requirePatientSelf(user);
    await this.assertDoctorAndDepartment(hospitalId, input.doctorId, input.departmentId);
    const scheduledAt = new Date(input.preferredAt);
    this.assertFuture(scheduledAt);
    const open = await this.prisma.appointment.count({
      where: { hospitalId, patientId, status: 'REQUESTED' },
    });
    if (open >= 3) throw new ConflictError('You already have 3 requests waiting for confirmation');

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.appointment.create({
        data: {
          hospitalId,
          patientId,
          doctorId: input.doctorId,
          departmentId: input.departmentId,
          scheduledAt,
          reason: input.reason,
          status: 'REQUESTED',
        },
        select: { id: true, scheduledAt: true, status: true },
      });
      await this.audit.record(
        {
          actor: user,
          action: 'appointment.request',
          resourceType: 'appointment',
          resourceId: created.id,
          patientId,
        },
        tx,
      );
      return created;
    });
    this.realtime.emitToRoom(rooms.role(hospitalId, 'RECEPTIONIST'), RealtimeEvent.QueueUpdated, {
      appointmentId: row.id,
    });
    return row;
  }

  /** A patient may cancel their own request or upcoming booking. */
  async cancelMine(user: AuthenticatedUser, id: string) {
    const { patientId, hospitalId } = this.access.requirePatientSelf(user);
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, hospitalId, patientId },
      select: { id: true, status: true, doctorId: true },
    });
    if (!appointment) throw new NotFoundError('Appointment');
    if (appointment.status !== 'REQUESTED' && appointment.status !== 'SCHEDULED') {
      throw new DomainValidationError('This appointment can no longer be cancelled');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.appointment.update({ where: { id }, data: { status: 'CANCELLED' } });
      await this.audit.record(
        {
          actor: user,
          action: 'appointment.cancel_self',
          resourceType: 'appointment',
          resourceId: id,
          patientId,
        },
        tx,
      );
    });
    this.emitQueue(hospitalId, id, appointment.doctorId);
    return { id, status: 'CANCELLED' as const };
  }

  // ---------------------------------------------------------------------------

  private async findInScope(hospitalId: string, id: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, hospitalId, patient: { deletedAt: null } },
      select: {
        id: true,
        status: true,
        patientId: true,
        doctorId: true,
        departmentId: true,
        scheduledAt: true,
        durationMin: true,
        reason: true,
        encounterId: true,
      },
    });
    if (!appointment) throw new NotFoundError('Appointment');
    return appointment;
  }

  private async assertDoctorAndDepartment(hospitalId: string, doctorId: string, departmentId: string) {
    const [doctor, department] = await Promise.all([
      this.prisma.staffMembership.findFirst({
        where: { hospitalId, userId: doctorId, role: 'DOCTOR', isActive: true },
        select: { id: true },
      }),
      this.prisma.department.findFirst({ where: { id: departmentId, hospitalId }, select: { id: true } }),
    ]);
    if (!doctor) throw new DomainValidationError('Choose an active doctor in this hospital', { field: 'doctorId' });
    if (!department) throw new DomainValidationError('Choose a department in this hospital', { field: 'departmentId' });
  }

  private assertFuture(at: Date) {
    // Five minutes of grace so walk-ins can be booked "now".
    if (at.getTime() < Date.now() - 5 * 60_000) {
      throw new DomainValidationError('Choose a time in the future', { field: 'scheduledAt' });
    }
  }

  private async assertSlotFree(
    hospitalId: string,
    doctorId: string,
    start: Date,
    durationMin: number,
    excludeId?: string,
  ) {
    const end = new Date(start.getTime() + durationMin * 60_000);
    // Appointments are at most 240 minutes, so only those starting in the prior 4h can overlap.
    const candidates = await this.prisma.appointment.findMany({
      where: {
        hospitalId,
        doctorId,
        status: { in: ACTIVE_STATUSES.filter((s) => s !== 'REQUESTED') },
        scheduledAt: { gte: new Date(start.getTime() - 240 * 60_000), lt: end },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true, scheduledAt: true, durationMin: true },
    });
    const clash = candidates.find((c) => c.scheduledAt.getTime() + c.durationMin * 60_000 > start.getTime());
    if (clash) throw new ConflictError('The doctor already has an appointment at that time', { appointmentId: clash.id });
  }

  private emitQueue(hospitalId: string, appointmentId: string, doctorId: string) {
    this.realtime.emitToRoom(rooms.hospital(hospitalId), RealtimeEvent.QueueUpdated, { appointmentId });
    this.realtime.emitToRoom(rooms.user(doctorId), RealtimeEvent.QueueUpdated, { appointmentId });
  }

  private async notifyPatient(hospitalId: string, userId: string | null, title: string) {
    if (!userId) return;
    try {
      await this.notifications.notify({
        hospitalId,
        userId,
        type: 'appointment',
        title,
        body: 'Open your appointments to see the details.',
        link: '/portal/patient/appointments',
      });
    } catch (error) {
      this.logger.warn(`Appointment notification failed: ${(error as Error).message}`);
    }
  }

  /** Email never fails the request; the body holds only the time and hospital name. */
  private async sendEmail(
    kind: 'confirmed' | 'cancelled',
    hospitalId: string,
    patient: { id: string; firstName: string; email: string | null },
    appointmentId: string,
    at: Date,
  ) {
    if (!patient.email) return;
    try {
      const optOut = await this.prisma.consent.findFirst({
        where: { patientId: patient.id, type: 'EMAIL_NOTIFICATIONS', granted: false },
        select: { id: true },
      });
      if (optOut) return;
      const hospital = await this.prisma.hospital.findUniqueOrThrow({
        where: { id: hospitalId },
        select: { name: true, timezone: true },
      });
      const data = {
        name: patient.firstName,
        hospitalName: hospital.name,
        when: formatWhen(at, hospital.timezone),
        portalUrl: `${this.config.APP_WEB_URL}/portal/patient/appointments`,
      };
      if (kind === 'confirmed') await this.email.sendAppointmentConfirmed(patient.email, data, appointmentId);
      else await this.email.sendAppointmentCancelled(patient.email, data, appointmentId);
    } catch (error) {
      this.logger.warn(`Appointment ${kind} email failed: ${(error as Error).message}`);
    }
  }
}
