import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  CareRelationshipRequiredError,
  ConflictError,
  DomainValidationError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { RealtimeService } from '../../realtime/realtime.service.js';
import type { AccessService } from '../access/access.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { EncountersService } from './encounters.service.js';

const user = (role: string, id = 'd1') =>
  ({ id, email: 's@h.test', role, hospitalId: 'h1', patientId: null }) as AuthenticatedUser;
const patientUser = { id: 'u1', email: 'p@h.test', role: 'PATIENT', hospitalId: 'h1', patientId: 'p1' } as AuthenticatedUser;

const encounterRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'e1',
  hospitalId: 'h1',
  patientId: 'p1',
  departmentId: 'dep1',
  attendingId: 'd1',
  status: 'IN_PROGRESS',
  ...overrides,
});

function setup() {
  const tx = {
    encounter: {
      create: vi.fn().mockResolvedValue({ id: 'e9', status: 'IN_PROGRESS', type: 'OUTPATIENT', startedAt: new Date() }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    appointment: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    diagnosis: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'dx1', ...data })),
    },
    clinicalNote: {
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'n1', ...data })),
    },
  };
  const prisma = {
    encounter: {
      findMany: vi.fn().mockResolvedValue([]),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'e1', patientId: 'p1' }),
    },
    staffMembership: { findFirst: vi.fn().mockResolvedValue({ departmentId: 'dep1' }) },
    appointment: { findFirst: vi.fn().mockResolvedValue({ encounterId: null }) },
    admission: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const access = {
    requireHospital: vi.fn().mockReturnValue('h1'),
    requirePatientSelf: vi.fn().mockReturnValue({ patientId: 'p1', hospitalId: 'h1' }),
    assertCanAccessPatient: vi.fn().mockResolvedValue(undefined),
    getEncounterForCare: vi.fn().mockResolvedValue(encounterRow()),
    careWhere: vi.fn().mockResolvedValue({ careTeam: { some: { staffId: 'n1' } } }),
  };
  const audit = { record: vi.fn(), recordSafely: vi.fn() };
  const realtime = { emitToRoom: vi.fn() };
  const service = new EncountersService(
    prisma as unknown as PrismaService,
    access as unknown as AccessService,
    audit as unknown as AuditService,
    realtime as unknown as RealtimeService,
  );
  return { service, prisma, tx, access, audit, realtime };
}

describe('EncountersService.listActive', () => {
  it('limits a doctor to encounters they attend', async () => {
    const { service, prisma, access } = setup();
    await service.listActive(user('DOCTOR'));
    const where = prisma.encounter.findMany.mock.calls[0]![0].where;
    expect(where).toMatchObject({ hospitalId: 'h1', attendingId: 'd1', status: { in: ['CHECKED_IN', 'IN_PROGRESS'] } });
    expect(access.careWhere).not.toHaveBeenCalled();
  });

  it('limits a nurse to patients in their care', async () => {
    const { service, prisma, access } = setup();
    await service.listActive(user('NURSE', 'n1'));
    const where = prisma.encounter.findMany.mock.calls[0]![0].where;
    expect(where.attendingId).toBeUndefined();
    expect(where.patient.AND).toEqual([await access.careWhere.mock.results[0]!.value]);
  });
});

describe('EncountersService reads', () => {
  it('checks care and audits a patient history read', async () => {
    const { service, access, audit } = setup();
    await service.listForPatient(user('DOCTOR'), 'p1');
    expect(access.assertCanAccessPatient).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1' }), 'p1');
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'encounter.list', patientId: 'p1' }));
  });

  it('refuses a history read without a care relationship and does not audit a read', async () => {
    const { service, access, audit, prisma } = setup();
    access.assertCanAccessPatient.mockRejectedValue(new CareRelationshipRequiredError());
    await expect(service.listForPatient(user('DOCTOR'), 'p1')).rejects.toBeInstanceOf(CareRelationshipRequiredError);
    expect(prisma.encounter.findMany).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('audits the detail read', async () => {
    const { service, audit } = setup();
    await service.getDetail(user('DOCTOR'), 'e1');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'encounter.read', resourceId: 'e1', patientId: 'p1' }),
    );
  });

  it('shows a patient only standard-visibility notes for their own record', async () => {
    const { service, prisma, audit } = setup();
    await service.listMine(patientUser);
    const args = prisma.encounter.findMany.mock.calls[0]![0];
    expect(args.where).toMatchObject({ hospitalId: 'h1', patientId: 'p1' });
    expect(args.select.clinicalNotes.where).toMatchObject({ visibility: 'STANDARD' });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'encounter.list_self' }));
  });
});

describe('EncountersService.start', () => {
  const input = { patientId: 'p1', appointmentId: undefined, type: 'EMERGENCY' as const, chiefComplaint: 'Chest pain' };

  it('opens an in-progress encounter in the doctor’s department and audits without PHI', async () => {
    const { service, tx, audit } = setup();
    await service.start(user('DOCTOR'), input);
    expect(tx.encounter.create.mock.calls[0]![0].data).toMatchObject({
      hospitalId: 'h1',
      departmentId: 'dep1',
      attendingId: 'd1',
      status: 'IN_PROGRESS',
      type: 'EMERGENCY',
    });
    const entry = audit.record.mock.calls[0]![0];
    expect(entry.action).toBe('encounter.create');
    expect(JSON.stringify(entry.metadata)).not.toContain('Chest');
  });

  it('requires a care relationship', async () => {
    const { service, access, tx } = setup();
    access.assertCanAccessPatient.mockRejectedValue(new CareRelationshipRequiredError());
    await expect(service.start(user('DOCTOR'), input)).rejects.toBeInstanceOf(CareRelationshipRequiredError);
    expect(tx.encounter.create).not.toHaveBeenCalled();
  });

  it('requires a department', async () => {
    const { service, prisma } = setup();
    prisma.staffMembership.findFirst.mockResolvedValue({ departmentId: null });
    await expect(service.start(user('DOCTOR'), input)).rejects.toBeInstanceOf(DomainValidationError);
  });

  it('rejects an appointment from another patient or hospital', async () => {
    const { service, prisma } = setup();
    prisma.appointment.findFirst.mockResolvedValue(null);
    await expect(service.start(user('DOCTOR'), { ...input, appointmentId: 'a1' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('rejects an appointment that already has an encounter, including a concurrent link', async () => {
    const { service, prisma, tx } = setup();
    prisma.appointment.findFirst.mockResolvedValueOnce({ encounterId: 'e0' });
    await expect(service.start(user('DOCTOR'), { ...input, appointmentId: 'a1' })).rejects.toBeInstanceOf(
      ConflictError,
    );
    tx.appointment.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.start(user('DOCTOR'), { ...input, appointmentId: 'a1' })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });
});

describe('EncountersService status changes', () => {
  it('begins a checked-in encounter and claims it', async () => {
    const { service, access, tx, realtime } = setup();
    access.getEncounterForCare.mockResolvedValue(encounterRow({ status: 'CHECKED_IN', attendingId: null }));
    await expect(service.begin(user('DOCTOR'), 'e1')).resolves.toEqual({ id: 'e1', status: 'IN_PROGRESS' });
    expect(tx.encounter.updateMany).toHaveBeenCalledWith({
      where: { id: 'e1', status: 'CHECKED_IN' },
      data: { attendingId: 'd1', status: 'IN_PROGRESS' },
    });
    expect(realtime.emitToRoom).toHaveBeenCalledWith('hospital:h1', 'queue.updated', { encounterId: 'e1' });
  });

  it('will not let a doctor begin another doctor’s encounter', async () => {
    const { service, access } = setup();
    access.getEncounterForCare.mockResolvedValue(encounterRow({ status: 'CHECKED_IN', attendingId: 'd2' }));
    await expect(service.begin(user('DOCTOR'), 'e1')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects begin from the wrong status and a lost race', async () => {
    const { service, access, tx } = setup();
    await expect(service.begin(user('DOCTOR'), 'e1')).rejects.toBeInstanceOf(DomainValidationError);
    access.getEncounterForCare.mockResolvedValue(encounterRow({ status: 'CHECKED_IN' }));
    tx.encounter.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.begin(user('DOCTOR'), 'e1')).rejects.toBeInstanceOf(ConflictError);
  });

  it('completes the encounter and its appointment', async () => {
    const { service, tx, audit } = setup();
    await expect(service.complete(user('DOCTOR'), 'e1')).resolves.toEqual({ id: 'e1', status: 'COMPLETED' });
    expect(tx.appointment.updateMany).toHaveBeenCalledWith({
      where: { encounterId: 'e1', status: 'CHECKED_IN' },
      data: { status: 'COMPLETED' },
    });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'encounter.complete' }), tx);
  });

  it('only the attending doctor completes, and not while the patient is admitted', async () => {
    const { service, prisma } = setup();
    await expect(service.complete(user('DOCTOR', 'd2'), 'e1')).rejects.toBeInstanceOf(ForbiddenError);
    prisma.admission.findFirst.mockResolvedValue({ id: 'adm1' });
    await expect(service.complete(user('DOCTOR'), 'e1')).rejects.toBeInstanceOf(DomainValidationError);
  });
});

describe('EncountersService clinical documentation', () => {
  it('adds a diagnosis, demotes the old primary and emits ids only', async () => {
    const { service, tx, realtime } = setup();
    const dx = await service.addDiagnosis(user('DOCTOR'), 'e1', {
      code: 'j18.9',
      description: 'Pneumonia',
      isPrimary: true,
    });
    expect(dx.code).toBe('J18.9');
    expect(tx.diagnosis.updateMany).toHaveBeenCalled();
    expect(realtime.emitToRoom).toHaveBeenCalledWith('hospital:h1:department:dep1', 'diagnosis.added', {
      encounterId: 'e1',
      diagnosisId: 'dx1',
    });
    expect(JSON.stringify(realtime.emitToRoom.mock.calls)).not.toContain('Pneumonia');
  });

  it('refuses a diagnosis on a closed encounter', async () => {
    const { service, access } = setup();
    access.getEncounterForCare.mockResolvedValue(encounterRow({ status: 'COMPLETED' }));
    await expect(
      service.addDiagnosis(user('DOCTOR'), 'e1', { code: 'J18.9', description: 'x', isPrimary: false }),
    ).rejects.toBeInstanceOf(DomainValidationError);
  });

  it('signs notes on save and audits without the note body', async () => {
    const { service, tx, audit } = setup();
    await service.addNote(user('DOCTOR'), 'e1', { type: 'PROGRESS', body: 'Secret clinical text' });
    expect(tx.clinicalNote.create.mock.calls[0]![0].data.signedAt).toBeInstanceOf(Date);
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain('Secret');
  });
});
