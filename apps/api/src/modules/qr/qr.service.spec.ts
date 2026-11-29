import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { hashToken } from '../../common/crypto/tokens.js';
import { DomainValidationError, ForbiddenError } from '../../common/errors/domain-errors.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AccessService } from '../access/access.service.js';
import type { AuditService } from '../audit/audit.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { QR_INVALID_MESSAGE, QrService } from './qr.service.js';

const staff = (role: string) =>
  ({ id: 's1', email: 's@h.test', role, hospitalId: 'h1', patientId: null }) as AuthenticatedUser;
const patientUser = { id: 'u1', email: 'p@h.test', role: 'PATIENT', hospitalId: 'h1', patientId: 'p1' } as AuthenticatedUser;

const VALID = `nanakflow:p:${'a'.repeat(43)}`;

function setup() {
  const tx = {
    patientQrToken: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      create: vi.fn().mockResolvedValue({ id: 'q1' }),
    },
  };
  const prisma = {
    patientQrToken: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUnique: vi.fn().mockResolvedValue(null),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'q1', patientId: 'p1' }),
    },
    patient: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'p1',
        mrn: 'NFG-2026-000001',
        firstName: 'Asha',
        lastName: 'Rao',
        dateOfBirth: new Date('1990-04-12'),
        sex: 'FEMALE',
        userId: 'u1',
      }),
      findUniqueOrThrow: vi.fn().mockImplementation(({ select }) =>
        Promise.resolve(
          select.allergies
            ? { bloodGroup: 'O+', allergies: [{ id: 'a1', substance: 'Penicillin' }] }
            : select.phone
              ? { phone: '555', email: 'p@h.test', insuranceProvider: 'Acme' }
              : { insuranceProvider: 'Acme', insurancePolicyNumber: 'X1' },
        ),
      ),
    },
    appointment: { findMany: vi.fn().mockResolvedValue([]) },
    encounter: { findMany: vi.fn().mockResolvedValue([{ id: 'e1' }]) },
    prescription: { findMany: vi.fn().mockResolvedValue([{ id: 'rx1' }]) },
    labOrder: { findMany: vi.fn().mockResolvedValue([]) },
    invoice: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const access = {
    requireHospital: vi.fn().mockReturnValue('h1'),
    requirePatientSelf: vi.fn().mockReturnValue({ patientId: 'p1', hospitalId: 'h1' }),
    hasCareRelationship: vi.fn().mockResolvedValue(false),
  };
  const audit = { record: vi.fn(), recordSafely: vi.fn() };
  const notifications = { notify: vi.fn().mockResolvedValue(undefined) };
  const service = new QrService(
    prisma as unknown as PrismaService,
    access as unknown as AccessService,
    audit as unknown as AuditService,
    notifications as unknown as NotificationsService,
  );
  return { service, prisma, tx, access, audit, notifications };
}

describe('QrService.issue', () => {
  it('stores only the hash, retires older codes and returns a 30-second opaque payload', async () => {
    const { service, tx } = setup();
    const result = await service.issue(patientUser);

    expect(result.payload).toMatch(/^nanakflow:p:[A-Za-z0-9_-]{22,128}$/);
    expect(result.ttlSeconds).toBe(30);
    const raw = result.payload.slice('nanakflow:p:'.length);
    const stored = tx.patientQrToken.create.mock.calls[0]![0].data;
    expect(stored).toMatchObject({ hospitalId: 'h1', patientId: 'p1', tokenHash: hashToken(raw) });
    expect(JSON.stringify(stored)).not.toContain(raw);
    expect(tx.patientQrToken.updateMany.mock.calls[0]![0].where).toMatchObject({ patientId: 'p1', usedAt: null });
    const ttl = result.expiresAt.getTime() - Date.now();
    expect(ttl).toBeGreaterThan(28_000);
    expect(ttl).toBeLessThanOrEqual(30_000);
  });
});

describe('QrService.scan', () => {
  it('claims atomically within the session hospital and audits success', async () => {
    const { service, prisma, audit, notifications } = setup();
    const result = await service.scan(staff('RECEPTIONIST'), VALID);

    expect(prisma.patientQrToken.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        tokenHash: hashToken('a'.repeat(43)),
        hospitalId: 'h1',
        usedAt: null,
        expiresAt: { gt: expect.any(Date) },
      }),
      data: expect.objectContaining({ usedById: 's1' }),
    });
    expect(result.patient).not.toHaveProperty('userId');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'patient_qr.scan', patientId: 'p1', resourceId: 'q1' }),
    );
    const note = notifications.notify.mock.calls[0]![0];
    expect(note.userId).toBe('u1');
    expect(note.body).not.toContain('Asha');
  });

  it('rejects a replayed token with the generic message and audits the failure', async () => {
    const { service, prisma, audit } = setup();
    prisma.patientQrToken.updateMany.mockResolvedValue({ count: 0 });
    prisma.patientQrToken.findUnique.mockResolvedValue({ hospitalId: 'h1', usedAt: new Date(), patientId: 'p1' });

    await expect(service.scan(staff('DOCTOR'), VALID)).rejects.toThrow(QR_INVALID_MESSAGE);
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'patient_qr.scan_failed',
        patientId: 'p1',
        metadata: expect.objectContaining({ reason: 'used' }),
      }),
    );
    expect(prisma.patient.findFirst).not.toHaveBeenCalled();
  });

  it('treats an expired token as a failure', async () => {
    const { service, prisma, audit } = setup();
    prisma.patientQrToken.updateMany.mockResolvedValue({ count: 0 });
    prisma.patientQrToken.findUnique.mockResolvedValue({ hospitalId: 'h1', usedAt: null, patientId: 'p1' });
    await expect(service.scan(staff('NURSE'), VALID)).rejects.toBeInstanceOf(DomainValidationError);
    expect(audit.recordSafely.mock.calls[0]![0].metadata.reason).toBe('expired');
  });

  it('does not reveal or link patients from another hospital', async () => {
    const { service, prisma, audit } = setup();
    prisma.patientQrToken.updateMany.mockResolvedValue({ count: 0 });
    prisma.patientQrToken.findUnique.mockResolvedValue({ hospitalId: 'h2', usedAt: null, patientId: 'p9' });

    const error = await service.scan(staff('DOCTOR'), VALID).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DomainValidationError);
    expect((error as Error).message).toBe(QR_INVALID_MESSAGE);
    const entry = audit.recordSafely.mock.calls[0]![0];
    expect(entry.patientId).toBeNull();
    expect(entry.metadata.reason).toBe('other_hospital');
  });

  it('rejects malformed payloads without touching the token table', async () => {
    const { service, prisma, audit } = setup();
    await expect(service.scan(staff('PHARMACIST'), 'Asha Rao, DOB 1990')).rejects.toBeInstanceOf(DomainValidationError);
    expect(prisma.patientQrToken.updateMany).not.toHaveBeenCalled();
    expect(audit.recordSafely.mock.calls[0]![0].metadata.reason).toBe('malformed');
  });

  it('refuses roles that are not point-of-care staff', async () => {
    const { service, prisma } = setup();
    await expect(service.scan(staff('HOSPITAL_ADMIN'), VALID)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(service.scan(patientUser, VALID)).rejects.toBeInstanceOf(ForbiddenError);
    expect(prisma.patientQrToken.updateMany).not.toHaveBeenCalled();
  });

  describe('role-filtered views', () => {
    it('gives reception contact details and no clinical data', async () => {
      const { service } = setup();
      const result = (await service.scan(staff('RECEPTIONIST'), VALID)) as Record<string, unknown>;
      expect(result).toHaveProperty('contact');
      expect(result).toHaveProperty('appointmentsToday');
      expect(result).not.toHaveProperty('clinical');
    });

    it('gives the pharmacy allergies and prescriptions but no contact details', async () => {
      const { service } = setup();
      const result = (await service.scan(staff('PHARMACIST'), VALID)) as Record<string, unknown>;
      expect(result).toHaveProperty('clinical');
      expect(result).toHaveProperty('activePrescriptions');
      expect(result).not.toHaveProperty('contact');
      expect(result).not.toHaveProperty('coverage');
    });

    it('shows a doctor allergies always but encounters only with a care relationship', async () => {
      const { service, access, prisma } = setup();
      const without = (await service.scan(staff('DOCTOR'), VALID)) as Record<string, unknown>;
      expect(without).toMatchObject({ careRelationship: false, activeEncounters: [] });
      expect(without).toHaveProperty('clinical');
      expect(prisma.encounter.findMany).not.toHaveBeenCalled();

      access.hasCareRelationship.mockResolvedValue(true);
      const withCare = (await service.scan(staff('DOCTOR'), VALID)) as Record<string, unknown>;
      expect(withCare).toMatchObject({ careRelationship: true, activeEncounters: [{ id: 'e1' }] });
    });

    it('gives billing coverage and invoices only', async () => {
      const { service } = setup();
      const result = (await service.scan(staff('BILLING_OFFICER'), VALID)) as Record<string, unknown>;
      expect(result).toHaveProperty('coverage');
      expect(result).toHaveProperty('openInvoices');
      expect(result).not.toHaveProperty('clinical');
      expect(result).not.toHaveProperty('contact');
    });
  });
});
