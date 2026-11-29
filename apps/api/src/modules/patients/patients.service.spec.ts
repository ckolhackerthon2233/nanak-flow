import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ConflictError } from '../../common/errors/domain-errors.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { RealtimeService } from '../../realtime/realtime.service.js';
import type { AccessService } from '../access/access.service.js';
import type { AuditService } from '../audit/audit.service.js';
import type { InvitationsService } from './invitations.service.js';
import { formatMrn, PatientsService } from './patients.service.js';

const receptionist = {
  id: 'r1',
  email: 'r@h.test',
  role: 'RECEPTIONIST',
  hospitalId: 'h1',
  patientId: null,
} as AuthenticatedUser;

const input = {
  firstName: 'Asha',
  lastName: 'Rao',
  dateOfBirth: '1990-04-12',
  sex: 'FEMALE' as const,
  email: 'asha@example.test',
  address: undefined,
  insuranceProvider: undefined,
  insurancePolicyNumber: undefined,
  allergies: [{ substance: 'Penicillin', reaction: undefined, severity: 'SEVERE' as const }],
  sendInvitation: true,
};

function setup() {
  const tx = {
    patient: {
      count: vi.fn().mockResolvedValue(4),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'p1', mrn: data.mrn })),
    },
  };
  const prisma = {
    hospital: { findUniqueOrThrow: vi.fn().mockResolvedValue({ code: 'nfg' }) },
    patient: { findFirst: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const access = {
    requireHospital: vi.fn().mockReturnValue('h1'),
    careWhere: vi.fn().mockResolvedValue({}),
  };
  const audit = { record: vi.fn(), recordSafely: vi.fn() };
  const realtime = { emitToRoom: vi.fn() };
  const invitations = { send: vi.fn().mockResolvedValue({ invitationId: 'inv1', emailSent: true }) };
  const service = new PatientsService(
    prisma as unknown as PrismaService,
    access as unknown as AccessService,
    audit as unknown as AuditService,
    realtime as unknown as RealtimeService,
    invitations as unknown as InvitationsService,
  );
  return { service, prisma, tx, access, audit, realtime, invitations };
}

describe('formatMrn', () => {
  it('pads the sequence and upper-cases the hospital code', () => {
    expect(formatMrn('nfg', 2026, 42)).toBe('NFG-2026-000042');
  });
});

describe('PatientsService.register', () => {
  it('creates the patient with an MRN, audits it, emits an id-only event and invites', async () => {
    const { service, tx, audit, realtime, invitations } = setup();
    const result = await service.register(receptionist, input);

    const year = new Date().getUTCFullYear();
    expect(result.patient.mrn).toBe(`NFG-${year}-000005`);
    const data = tx.patient.create.mock.calls[0]![0].data;
    expect(data.hospitalId).toBe('h1');
    expect(data.allergies.create[0]).toMatchObject({ hospitalId: 'h1', substance: 'Penicillin' });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'patient.create' }), tx);
    expect(realtime.emitToRoom).toHaveBeenCalledWith('hospital:h1', 'patient.registered', { patientId: 'p1' });
    expect(invitations.send).toHaveBeenCalledWith(receptionist, 'p1');
  });

  it('skips the invitation when reception opts out', async () => {
    const { service, invitations } = setup();
    const result = await service.register(receptionist, { ...input, sendInvitation: false });
    expect(invitations.send).not.toHaveBeenCalled();
    expect(result.invitation).toBeNull();
  });

  it('rejects a duplicate email in the same hospital', async () => {
    const { service, prisma } = setup();
    prisma.patient.findFirst.mockResolvedValue({ id: 'p0' });
    await expect(service.register(receptionist, input)).rejects.toBeInstanceOf(ConflictError);
  });

  it('retries with the next MRN after a unique-constraint race', async () => {
    const { service, tx } = setup();
    tx.patient.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }),
    );
    const result = await service.register(receptionist, input);
    expect(tx.patient.create).toHaveBeenCalledTimes(2);
    expect(result.patient.mrn).toMatch(/-000006$/);
  });
});

describe('PatientsService.search', () => {
  it('always filters by the session hospital and the care scope, and audits', async () => {
    const { service, prisma, access, audit } = setup();
    access.careWhere.mockResolvedValue({ OR: [{ id: 'care' }] });
    await service.search(receptionist, { q: 'asha rao', limit: 10 });
    const where = prisma.patient.findMany.mock.calls[0]![0].where;
    expect(where.AND[0]).toEqual({ hospitalId: 'h1', deletedAt: null });
    expect(where.AND[1]).toEqual({ OR: [{ id: 'care' }] });
    expect(where.AND).toHaveLength(4);
    expect(audit.recordSafely).toHaveBeenCalledWith(expect.objectContaining({ action: 'patient.search' }));
  });
});

describe('PatientsService self profile', () => {
  const patientUser = {
    id: 'u9',
    email: 'p@h.test',
    role: 'PATIENT',
    hospitalId: 'h1',
    patientId: 'p9',
  } as AuthenticatedUser;

  const profileRow = {
    id: 'p9',
    mrn: 'NFG-2026-000009',
    firstName: 'Asha',
    lastName: 'Rao',
    dateOfBirth: new Date('1990-04-12'),
    sex: 'FEMALE',
    phone: '+91 98100 00000',
    email: 'p@h.test',
    address: '12 Lake Road',
    bloodGroup: null,
    insuranceProvider: null,
    insurancePolicyNumber: null,
    emergencyContacts: [] as { name: string; relationship: string; phone: string }[],
  };

  const update = {
    phone: '+91 98100 00000',
    address: '12 Lake Road',
    bloodGroup: 'O+' as const,
    insuranceProvider: undefined,
    insurancePolicyNumber: undefined,
    emergencyContact: { name: 'Ravi Rao', relationship: 'Brother', phone: '+91 98100 11111' },
  };

  function selfSetup(contact: { id: string } | null) {
    const base = setup();
    const contacts = [update.emergencyContact];
    const tx = {
      patient: {
        findFirst: vi.fn().mockResolvedValue({ id: 'p9' }),
        update: vi.fn().mockResolvedValue({ ...profileRow, emergencyContacts: contacts }),
      },
      emergencyContact: {
        findFirst: vi.fn().mockResolvedValue(contact),
        update: vi.fn(),
        create: vi.fn(),
      },
    };
    const prisma = base.prisma as unknown as Record<string, unknown>;
    prisma.$transaction = vi.fn((fn: (t: typeof tx) => unknown) => fn(tx));
    (prisma.patient as Record<string, unknown>).findFirst = vi.fn().mockResolvedValue(profileRow);
    (base.access as Record<string, unknown>).requirePatientSelf = vi
      .fn()
      .mockReturnValue({ patientId: 'p9', hospitalId: 'h1' });
    return { ...base, tx };
  }

  it('reads the session patient, audits it and reports an incomplete profile', async () => {
    const { service, prisma, audit } = selfSetup(null);
    const result = await service.getSelf(patientUser);
    expect(prisma.patient.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'p9', hospitalId: 'h1', deletedAt: null } }),
    );
    expect(result.complete).toBe(false);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'patient.read_self', patientId: 'p9' }));
  });

  it('creates the first emergency contact and returns a complete profile', async () => {
    const { service, tx, audit } = selfSetup(null);
    const result = await service.updateSelf(patientUser, update);
    expect(tx.emergencyContact.create).toHaveBeenCalledWith({
      data: { hospitalId: 'h1', patientId: 'p9', ...update.emergencyContact },
    });
    expect(tx.patient.update.mock.calls[0]![0].data).toMatchObject({ phone: update.phone, bloodGroup: 'O+' });
    expect(result.complete).toBe(true);
    const entry = audit.record.mock.calls[0]![0];
    expect(entry.action).toBe('patient.update_self');
    expect(JSON.stringify(entry.metadata)).not.toContain('Lake Road');
  });

  it('replaces the existing emergency contact instead of adding another', async () => {
    const { service, tx } = selfSetup({ id: 'ec1' });
    await service.updateSelf(patientUser, update);
    expect(tx.emergencyContact.update).toHaveBeenCalledWith({ where: { id: 'ec1' }, data: update.emergencyContact });
    expect(tx.emergencyContact.create).not.toHaveBeenCalled();
  });
});
