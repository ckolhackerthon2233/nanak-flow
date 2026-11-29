import { Injectable } from '@nestjs/common';
import type { addClinicalNoteSchema, addDiagnosisSchema, startEncounterSchema } from '@nanak-flow/shared';
import type { z } from 'zod';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  ConflictError,
  DomainValidationError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import type { EncounterStatus, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RealtimeEvent, rooms } from '../../realtime/realtime.events.js';
import { RealtimeService } from '../../realtime/realtime.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';

type StartInput = z.output<typeof startEncounterSchema>;
type DiagnosisInput = z.output<typeof addDiagnosisSchema>;
type NoteInput = z.output<typeof addClinicalNoteSchema>;

/** Encounters a clinician is still working on. */
export const ACTIVE_ENCOUNTER_STATUSES: EncounterStatus[] = ['CHECKED_IN', 'IN_PROGRESS'];

const patientSummary = {
  select: { id: true, mrn: true, firstName: true, lastName: true, dateOfBirth: true, sex: true },
} as const;

const encounterSummarySelect = {
  id: true,
  type: true,
  status: true,
  chiefComplaint: true,
  startedAt: true,
  endedAt: true,
  patientId: true,
  attending: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
} satisfies Prisma.EncounterSelect;

@Injectable()
export class EncountersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Worklist: a doctor's own open encounters, or a nurse's patients in care. */
  async listActive(user: AuthenticatedUser) {
    const hospitalId = this.access.requireHospital(user);
    const where: Prisma.EncounterWhereInput = {
      hospitalId,
      deletedAt: null,
      status: { in: ACTIVE_ENCOUNTER_STATUSES },
      patient: { deletedAt: null },
    };
    if (user.role === 'DOCTOR') {
      where.attendingId = user.id;
    } else {
      where.patient = { deletedAt: null, AND: [await this.access.careWhere(user, hospitalId)] };
    }

    const encounters = await this.prisma.encounter.findMany({
      where,
      select: { ...encounterSummarySelect, patient: patientSummary },
      orderBy: { startedAt: 'asc' },
      take: 200,
    });
    await this.audit.recordSafely({
      actor: user,
      action: 'encounter.list_active',
      resourceType: 'Encounter',
      metadata: { resultCount: encounters.length },
    });
    return encounters;
  }

  /** A patient's encounter history, newest first. */
  async listForPatient(user: AuthenticatedUser, patientId: string) {
    await this.access.assertCanAccessPatient(user, patientId);
    const hospitalId = this.access.requireHospital(user);
    const encounters = await this.prisma.encounter.findMany({
      where: { hospitalId, patientId, deletedAt: null },
      select: {
        ...encounterSummarySelect,
        diagnoses: {
          where: { deletedAt: null },
          select: { id: true, code: true, description: true, isPrimary: true },
        },
      },
      orderBy: { startedAt: 'desc' },
      take: 100,
    });
    await this.audit.record({
      actor: user,
      action: 'encounter.list',
      resourceType: 'Encounter',
      patientId,
      metadata: { resultCount: encounters.length },
    });
    return encounters;
  }

  /** Full encounter: diagnoses, notes and vitals. */
  async getDetail(user: AuthenticatedUser, encounterId: string) {
    await this.access.getEncounterForCare(user, encounterId);
    const encounter = await this.prisma.encounter.findUniqueOrThrow({
      where: { id: encounterId },
      select: {
        ...encounterSummarySelect,
        patient: patientSummary,
        diagnoses: {
          where: { deletedAt: null },
          select: {
            id: true,
            code: true,
            description: true,
            isPrimary: true,
            createdAt: true,
            recordedBy: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        clinicalNotes: {
          where: { deletedAt: null },
          select: {
            id: true,
            type: true,
            body: true,
            signedAt: true,
            createdAt: true,
            author: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        vitalSigns: {
          select: {
            id: true,
            recordedAt: true,
            temperatureC: true,
            heartRate: true,
            respiratoryRate: true,
            systolicBp: true,
            diastolicBp: true,
            oxygenSaturation: true,
            weightKg: true,
            recordedBy: { select: { id: true, name: true } },
          },
          orderBy: { recordedAt: 'desc' },
          take: 50,
        },
      },
    });
    await this.audit.record({
      actor: user,
      action: 'encounter.read',
      resourceType: 'Encounter',
      resourceId: encounterId,
      patientId: encounter.patientId,
    });
    return encounter;
  }

  /** A doctor opens a new encounter (walk-in, emergency or admission) for a patient in their care. */
  async start(user: AuthenticatedUser, input: StartInput) {
    const hospitalId = this.access.requireHospital(user);
    await this.access.assertCanAccessPatient(user, input.patientId);

    const membership = await this.prisma.staffMembership.findFirst({
      where: { userId: user.id, hospitalId, isActive: true },
      select: { departmentId: true },
    });
    if (!membership?.departmentId) {
      throw new DomainValidationError('You need a department before you can open encounters');
    }

    if (input.appointmentId) {
      const appointment = await this.prisma.appointment.findFirst({
        where: { id: input.appointmentId, hospitalId, patientId: input.patientId },
        select: { encounterId: true },
      });
      if (!appointment) throw new NotFoundError('Appointment');
      if (appointment.encounterId) throw new ConflictError('This appointment already has an encounter');
    }

    const encounter = await this.prisma.$transaction(async (tx) => {
      const created = await tx.encounter.create({
        data: {
          hospitalId,
          patientId: input.patientId,
          departmentId: membership.departmentId!,
          attendingId: user.id,
          type: input.type,
          status: 'IN_PROGRESS',
          chiefComplaint: input.chiefComplaint ?? null,
          startedAt: new Date(),
        },
        select: { id: true, status: true, type: true, startedAt: true },
      });
      if (input.appointmentId) {
        const linked = await tx.appointment.updateMany({
          where: { id: input.appointmentId, encounterId: null },
          data: { encounterId: created.id },
        });
        if (linked.count !== 1) throw new ConflictError('This appointment already has an encounter');
      }
      await this.audit.record(
        {
          actor: user,
          action: 'encounter.create',
          resourceType: 'Encounter',
          resourceId: created.id,
          patientId: input.patientId,
          metadata: { type: input.type, fromAppointment: Boolean(input.appointmentId) },
        },
        tx,
      );
      return created;
    });
    return encounter;
  }

  /** The doctor calls the patient in: CHECKED_IN → IN_PROGRESS. Unassigned encounters are claimed. */
  async begin(user: AuthenticatedUser, encounterId: string) {
    const encounter = await this.access.getEncounterForCare(user, encounterId);
    if (encounter.attendingId && encounter.attendingId !== user.id) {
      throw new ForbiddenError('Another doctor is attending this encounter');
    }
    return this.transition(user, encounter, 'CHECKED_IN', 'IN_PROGRESS', 'encounter.begin', {
      attendingId: user.id,
    });
  }

  /** Close the visit. Inpatients are closed by discharge, not here. */
  async complete(user: AuthenticatedUser, encounterId: string) {
    const encounter = await this.access.getEncounterForCare(user, encounterId);
    if (encounter.attendingId !== user.id) {
      throw new ForbiddenError('Only the attending doctor can complete this encounter');
    }
    if (!ACTIVE_ENCOUNTER_STATUSES.includes(encounter.status)) {
      throw new DomainValidationError(`Cannot complete an encounter that is ${encounter.status.toLowerCase()}`);
    }
    const admitted = await this.prisma.admission.findFirst({
      where: { encounterId, dischargedAt: null },
      select: { id: true },
    });
    if (admitted) throw new DomainValidationError('Discharge the patient before completing this encounter');

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.encounter.updateMany({
        where: { id: encounterId, status: encounter.status },
        data: { status: 'COMPLETED', endedAt: new Date() },
      });
      if (updated.count !== 1) throw new ConflictError('The encounter changed; refresh and try again');
      await tx.appointment.updateMany({
        where: { encounterId, status: 'CHECKED_IN' },
        data: { status: 'COMPLETED' },
      });
      await this.audit.record(
        {
          actor: user,
          action: 'encounter.complete',
          resourceType: 'Encounter',
          resourceId: encounterId,
          patientId: encounter.patientId,
          metadata: { from: encounter.status, to: 'COMPLETED' },
        },
        tx,
      );
      return { id: encounterId, status: 'COMPLETED' as const };
    });
    this.realtime.emitToRoom(rooms.hospital(encounter.hospitalId), RealtimeEvent.QueueUpdated, {
      encounterId,
    });
    return result;
  }

  async addDiagnosis(user: AuthenticatedUser, encounterId: string, input: DiagnosisInput) {
    const encounter = await this.access.getEncounterForCare(user, encounterId);
    if (!ACTIVE_ENCOUNTER_STATUSES.includes(encounter.status)) {
      throw new DomainValidationError('Diagnoses can only be added to an open encounter');
    }
    const diagnosis = await this.prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.diagnosis.updateMany({
          where: { encounterId, isPrimary: true, deletedAt: null },
          data: { isPrimary: false },
        });
      }
      const created = await tx.diagnosis.create({
        data: {
          hospitalId: encounter.hospitalId,
          encounterId,
          recordedById: user.id,
          code: input.code.toUpperCase(),
          description: input.description,
          isPrimary: input.isPrimary,
        },
        select: { id: true, code: true, description: true, isPrimary: true, createdAt: true },
      });
      await this.audit.record(
        {
          actor: user,
          action: 'diagnosis.create',
          resourceType: 'Diagnosis',
          resourceId: created.id,
          patientId: encounter.patientId,
          metadata: { encounterId },
        },
        tx,
      );
      return created;
    });
    this.realtime.emitToRoom(
      rooms.department(encounter.hospitalId, encounter.departmentId),
      RealtimeEvent.DiagnosisAdded,
      { encounterId, diagnosisId: diagnosis.id },
    );
    return diagnosis;
  }

  /** Notes are signed on save and never edited; corrections are new notes. */
  async addNote(user: AuthenticatedUser, encounterId: string, input: NoteInput) {
    const encounter = await this.access.getEncounterForCare(user, encounterId);
    if (encounter.status === 'CANCELLED') {
      throw new DomainValidationError('Cannot add notes to a cancelled encounter');
    }
    return this.prisma.$transaction(async (tx) => {
      const note = await tx.clinicalNote.create({
        data: {
          hospitalId: encounter.hospitalId,
          encounterId,
          authorId: user.id,
          type: input.type,
          body: input.body,
          signedAt: new Date(),
        },
        select: { id: true, type: true, body: true, signedAt: true, createdAt: true },
      });
      await this.audit.record(
        {
          actor: user,
          action: 'clinical_note.create',
          resourceType: 'ClinicalNote',
          resourceId: note.id,
          patientId: encounter.patientId,
          metadata: { encounterId, type: input.type },
        },
        tx,
      );
      return note;
    });
  }

  /** Patient portal: my visits with diagnoses and shareable notes. */
  async listMine(user: AuthenticatedUser) {
    const { patientId, hospitalId } = this.access.requirePatientSelf(user);
    const encounters = await this.prisma.encounter.findMany({
      where: { hospitalId, patientId, deletedAt: null, status: { not: 'CANCELLED' } },
      select: {
        ...encounterSummarySelect,
        diagnoses: {
          where: { deletedAt: null },
          select: { id: true, code: true, description: true, isPrimary: true },
        },
        clinicalNotes: {
          where: { deletedAt: null, visibility: 'STANDARD' },
          select: { id: true, type: true, body: true, signedAt: true, author: { select: { name: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { startedAt: 'desc' },
      take: 100,
    });
    await this.audit.record({
      actor: user,
      action: 'encounter.list_self',
      resourceType: 'Encounter',
      patientId,
      metadata: { resultCount: encounters.length },
    });
    return encounters;
  }

  private async transition(
    user: AuthenticatedUser,
    encounter: { id: string; status: EncounterStatus; patientId: string; hospitalId: string },
    from: EncounterStatus,
    to: EncounterStatus,
    action: string,
    data: Prisma.EncounterUncheckedUpdateManyInput = {},
  ) {
    if (encounter.status !== from) {
      throw new DomainValidationError(`The encounter is ${encounter.status.toLowerCase()}`);
    }
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.encounter.updateMany({
        where: { id: encounter.id, status: from },
        data: { ...data, status: to },
      });
      if (updated.count !== 1) throw new ConflictError('The encounter changed; refresh and try again');
      await this.audit.record(
        {
          actor: user,
          action,
          resourceType: 'Encounter',
          resourceId: encounter.id,
          patientId: encounter.patientId,
          metadata: { from, to },
        },
        tx,
      );
    });
    this.realtime.emitToRoom(rooms.hospital(encounter.hospitalId), RealtimeEvent.QueueUpdated, {
      encounterId: encounter.id,
    });
    return { id: encounter.id, status: to };
  }
}
