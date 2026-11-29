import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ConflictError, DomainValidationError, NotFoundError } from '../../common/errors/domain-errors.js';
import type { AppConfig } from '../../config/app-config.js';
import type { EmailService } from '../../notifications/email/email.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { RealtimeService } from '../../realtime/realtime.service.js';
import type { AccessService } from '../access/access.service.js';
import type { AuditService } from '../audit/audit.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { APPOINTMENT_TRANSITIONS, AppointmentsService, dayBounds, formatWhen } from './appointments.service.js';

const user = (role: string, id = 's1') =>
  ({ id, email: 's@h.test', role, hospitalId: 'h1', patientId: null }) as AuthenticatedUser;
const patientUser = { id: 'u1', email: 'p@h.test', role: 'PATIENT', hospitalId: 'h1', patientId: 'p1' } as AuthenticatedUser;

const future = () => new Date(Date.now() + 24 * 3600_000);

const scheduled = (overrides: Record<string, unknown> = {}) => ({
  id: 'a1',
  status: 'SCHEDULED',
  patientId: 'p1',
  doctorId: 'd1',
  departmentId: 'dep1',
  scheduledAt: future(),
  durationMin: 15,
  reason: 'Cough',
  encounterId: null,
  ...overrides,
});

const patientRow = { id: 'p1', firstName: 'Asha', email: 'asha@example.test', userId: 'u1' };

function setup() {
  const tx = {
    appointment: {
      create: vi.fn().mockImplementation(({ data }) =>
        Promise.resolve({ id: 'a1', scheduledAt: data.scheduledAt, status: data.status }),
      ),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    encounter: {
      create: vi.fn().mockResolvedValue({ id: 'e1' }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const prisma = {
    appointment: {
      findFirst: vi.fn().mockResolvedValue(scheduled()),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    },
    staffMembership: {
      findFirst: vi.fn().mockResolvedValue({ id: 'm1' }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    department: {
      findFirst: vi.fn().mockResolvedValue({ id: 'dep1' }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    patient: { findUnique: vi.fn().mockResolvedValue(patientRow) },
    consent: { findFirst: vi.fn().mockResolvedValue(null) },
    hospital: { findUniqueOrThrow: vi.fn().mockResolvedValue({ name: 'Nanak General', timezone: 'Asia/Kolkata' }) },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const access = {
    requireHospital: vi.fn().mockReturnValue('h1'),
    requirePatientSelf: vi.fn().mockReturnValue({ patientId: 'p1', hospitalId: 'h1' }),
    getPatientInScope: vi.fn().mockResolvedValue(patientRow),
  };
  const audit = { record: vi.fn(), recordSafely: vi.fn() };
  const realtime = { emitToRoom: vi.fn() };
  const notifications = { notify: vi.fn().mockResolvedValue(undefined) };
  const email = {
    sendAppointmentConfirmed: vi.fn().mockResolvedValue(undefined),
    sendAppointmentCancelled: vi.fn().mockResolvedValue(undefined),
  };
  const config = { APP_WEB_URL: 'http://localhost:3000' } as AppConfig;
  const service = new AppointmentsService(
    prisma as unknown as PrismaService,
    access as unknown as AccessService,
    audit as unknown as AuditService,
    realtime as unknown as RealtimeService,
    notifications as unknown as NotificationsService,
    email as unknown as EmailService,
    config,
  );
  return { service, prisma, tx, access, audit, realtime, notifications, email };
}

const createInput = () => ({
  patientId: 'p1',
  doctorId: 'd1',
  departmentId: 'dep1',
  scheduledAt: future().toISOString(),
  durationMin: 15,
  reason: undefined,
});

describe('helpers', () => {
  it('formats the time in the hospital timezone', () => {
    expect(formatWhen(new Date('2026-12-02T05:00:00Z'), 'Asia/Kolkata')).toBe('Wed 2 Dec 2026, 10:30');
  });

  it('computes UTC day bounds', () => {
    const { gte, lt } = dayBounds('2026-12-02');
    expect(gte.toISOString()).toBe('2026-12-02T00:00:00.000Z');
    expect(lt.toISOString()).toBe('2026-12-03T00:00:00.000Z');
  });

  it('allows no moves out of terminal states', () => {
    expect(APPOINTMENT_TRANSITIONS.COMPLETED).toEqual([]);
    expect(APPOINTMENT_TRANSITIONS.CANCELLED).toEqual([]);
    expect(APPOINTMENT_TRANSITIONS.SCHEDULED).not.toContain('COMPLETED');
  });
});

describe('AppointmentsService.create', () => {
  it('books in the session hospital, audits, emits ids only and emails without PHI', async () => {
    const { service, tx, audit, realtime, email } = setup();
    const result = await service.create(user('RECEPTIONIST'), createInput());

    expect(result.status).toBe('SCHEDULED');
    expect(tx.appointment.create.mock.calls[0]![0].data).toMatchObject({ hospitalId: 'h1', patientId: 'p1' });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'appointment.create' }), tx);
    expect(realtime.emitToRoom).toHaveBeenCalledWith('hospital:h1', 'queue.updated', { appointmentId: 'a1' });
    const [to, data] = email.sendAppointmentConfirmed.mock.calls[0]!;
    expect(to).toBe('asha@example.test');
    expect(data.portalUrl).toBe('http://localhost:3000/portal/patient/appointments');
    expect(JSON.stringify(data)).not.toContain('Cough');
  });

  it('rejects a doctor from outside the hospital', async () => {
    const { service, prisma } = setup();
    prisma.staffMembership.findFirst.mockResolvedValue(null);
    await expect(service.create(user('RECEPTIONIST'), createInput())).rejects.toBeInstanceOf(DomainValidationError);
  });

  it('rejects an overlapping slot for the doctor', async () => {
    const { service, prisma } = setup();
    const input = createInput();
    prisma.appointment.findMany.mockResolvedValue([
      { id: 'a0', scheduledAt: new Date(new Date(input.scheduledAt).getTime() - 5 * 60_000), durationMin: 15 },
    ]);
    await expect(service.create(user('RECEPTIONIST'), input)).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects a time in the past', async () => {
    const { service } = setup();
    const input = { ...createInput(), scheduledAt: new Date(Date.now() - 3600_000).toISOString() };
    await expect(service.create(user('RECEPTIONIST'), input)).rejects.toBeInstanceOf(DomainValidationError);
  });

  it('skips the email when the patient opted out', async () => {
    const { service, prisma, email } = setup();
    prisma.consent.findFirst.mockResolvedValue({ id: 'c1' });
    await service.create(user('RECEPTIONIST'), createInput());
    expect(email.sendAppointmentConfirmed).not.toHaveBeenCalled();
  });

  it('still succeeds when the email fails', async () => {
    const { service, email } = setup();
    email.sendAppointmentConfirmed.mockRejectedValue(new Error('down'));
    await expect(service.create(user('RECEPTIONIST'), createInput())).resolves.toMatchObject({ id: 'a1' });
  });
});

describe('AppointmentsService.list', () => {
  it('forces doctors onto their own list', async () => {
    const { service, prisma, audit } = setup();
    await service.list(user('DOCTOR', 'd1'), { date: '2026-12-02', doctorId: 'd2', departmentId: undefined, status: undefined });
    const where = prisma.appointment.findMany.mock.calls[0]![0].where;
    expect(where).toMatchObject({ hospitalId: 'h1', doctorId: 'd1' });
    expect(audit.recordSafely).toHaveBeenCalledWith(expect.objectContaining({ action: 'appointment.list' }));
  });

  it('lets reception filter by doctor', async () => {
    const { service, prisma } = setup();
    await service.list(user('RECEPTIONIST'), { date: undefined, doctorId: 'd2', departmentId: undefined, status: undefined });
    expect(prisma.appointment.findMany.mock.calls[0]![0].where.doctorId).toBe('d2');
  });
});

describe('AppointmentsService.checkIn', () => {
  it('opens an outpatient encounter with a guarded update and emits the queue', async () => {
    const { service, tx, realtime } = setup();
    const result = await service.checkIn(user('RECEPTIONIST'), 'a1');
    expect(result).toMatchObject({ status: 'CHECKED_IN', encounterId: 'e1' });
    expect(tx.encounter.create.mock.calls[0]![0].data).toMatchObject({
      hospitalId: 'h1',
      type: 'OUTPATIENT',
      status: 'CHECKED_IN',
      attendingId: 'd1',
    });
    expect(tx.appointment.updateMany.mock.calls[0]![0].where).toMatchObject({ id: 'a1', status: 'SCHEDULED' });
    expect(realtime.emitToRoom).toHaveBeenCalledWith('user:d1', 'queue.updated', { appointmentId: 'a1' });
  });

  it('refuses to check in twice', async () => {
    const { service, prisma } = setup();
    prisma.appointment.findFirst.mockResolvedValue(scheduled({ status: 'CHECKED_IN' }));
    await expect(service.checkIn(user('RECEPTIONIST'), 'a1')).rejects.toBeInstanceOf(DomainValidationError);
  });

  it('fails on a concurrent check-in', async () => {
    const { service, tx } = setup();
    tx.appointment.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.checkIn(user('RECEPTIONIST'), 'a1')).rejects.toBeInstanceOf(ConflictError);
  });

  it('returns not found for another hospital', async () => {
    const { service, prisma } = setup();
    prisma.appointment.findFirst.mockResolvedValue(null);
    await expect(service.checkIn(user('RECEPTIONIST'), 'a1')).rejects.toBeInstanceOf(NotFoundError);
    expect(prisma.appointment.findFirst.mock.calls[0]![0].where).toMatchObject({ hospitalId: 'h1' });
  });
});

describe('AppointmentsService.updateStatus', () => {
  it('cancels, audits and emails the cancellation', async () => {
    const { service, audit, email } = setup();
    await service.updateStatus(user('RECEPTIONIST'), 'a1', 'CANCELLED');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'appointment.status', metadata: { from: 'SCHEDULED', to: 'CANCELLED' } }),
      expect.anything(),
    );
    expect(email.sendAppointmentCancelled).toHaveBeenCalled();
  });

  it('rejects an invalid transition', async () => {
    const { service } = setup();
    await expect(service.updateStatus(user('RECEPTIONIST'), 'a1', 'COMPLETED')).rejects.toBeInstanceOf(
      DomainValidationError,
    );
  });

  it('completes the encounter when the appointment completes', async () => {
    const { service, prisma, tx } = setup();
    prisma.appointment.findFirst.mockResolvedValue(scheduled({ status: 'CHECKED_IN', encounterId: 'e1' }));
    await service.updateStatus(user('DOCTOR', 'd1'), 'a1', 'COMPLETED');
    expect(tx.encounter.updateMany.mock.calls[0]![0].where.id).toBe('e1');
  });

  it("hides another doctor's appointment", async () => {
    const { service } = setup();
    await expect(service.updateStatus(user('DOCTOR', 'd2'), 'a1', 'NO_SHOW')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('AppointmentsService.confirm', () => {
  it('moves a request to scheduled and emails the confirmation', async () => {
    const { service, prisma, tx, email } = setup();
    prisma.appointment.findFirst.mockResolvedValue(scheduled({ status: 'REQUESTED' }));
    const result = await service.confirm(user('RECEPTIONIST'), 'a1', { doctorId: undefined, scheduledAt: undefined });
    expect(result.status).toBe('SCHEDULED');
    expect(tx.appointment.updateMany.mock.calls[0]![0].where.status).toBe('REQUESTED');
    expect(email.sendAppointmentConfirmed).toHaveBeenCalled();
  });

  it('refuses to confirm a booking that is not a request', async () => {
    const { service } = setup();
    await expect(
      service.confirm(user('RECEPTIONIST'), 'a1', { doctorId: undefined, scheduledAt: undefined }),
    ).rejects.toBeInstanceOf(DomainValidationError);
  });
});

describe('patient self-service', () => {
  it('lists only my appointments', async () => {
    const { service, prisma } = setup();
    await service.listMine(patientUser);
    expect(prisma.appointment.findMany.mock.calls[0]![0].where).toEqual({ hospitalId: 'h1', patientId: 'p1' });
  });

  it('creates a REQUESTED appointment and tells reception', async () => {
    const { service, tx, realtime } = setup();
    await service.request(patientUser, {
      departmentId: 'dep1',
      doctorId: 'd1',
      preferredAt: future().toISOString(),
      reason: undefined,
    });
    expect(tx.appointment.create.mock.calls[0]![0].data).toMatchObject({ patientId: 'p1', status: 'REQUESTED' });
    expect(realtime.emitToRoom).toHaveBeenCalledWith('hospital:h1:role:RECEPTIONIST', 'queue.updated', {
      appointmentId: 'a1',
    });
  });

  it('caps open requests', async () => {
    const { service, prisma } = setup();
    prisma.appointment.count.mockResolvedValue(3);
    await expect(
      service.request(patientUser, { departmentId: 'dep1', doctorId: 'd1', preferredAt: future().toISOString(), reason: undefined }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("cannot cancel someone else's appointment", async () => {
    const { service, prisma } = setup();
    prisma.appointment.findFirst.mockResolvedValue(null);
    await expect(service.cancelMine(patientUser, 'a9')).rejects.toBeInstanceOf(NotFoundError);
    expect(prisma.appointment.findFirst.mock.calls[0]![0].where).toMatchObject({ patientId: 'p1', hospitalId: 'h1' });
  });
});
