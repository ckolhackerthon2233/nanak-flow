import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { hashToken } from '../../common/crypto/tokens.js';
import {
  ConflictError,
  DomainValidationError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import type { AppConfig } from '../../config/app-config.js';
import type { EmailService } from '../../notifications/email/email.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AccessService } from '../access/access.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { InvitationsService } from './invitations.service.js';

const receptionist = {
  id: 'r1',
  email: 'r@h.test',
  role: 'RECEPTIONIST',
  hospitalId: 'h1',
  patientId: null,
} as AuthenticatedUser;

const patientRow = {
  id: 'p1',
  hospitalId: 'h1',
  mrn: 'NFG-2026-000001',
  firstName: 'Asha',
  email: 'asha@example.test',
  userId: null,
};

function setup(opts: { config?: Partial<AppConfig>; invitation?: Record<string, unknown> | null } = {}) {
  const tx = {
    patientInvitation: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockResolvedValue({ id: 'inv1' }),
    },
    patient: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: 'p1',
        firstName: 'Asha',
        lastName: 'Rao',
        userId: null,
        hospitalId: 'h1',
        deletedAt: null,
      }),
      update: vi.fn(),
    },
    user: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: 'u9' }) },
    account: { create: vi.fn() },
  };
  const prisma = {
    hospital: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ name: 'Nanak General' }),
      findUnique: vi.fn().mockResolvedValue({ name: 'Nanak General' }),
    },
    patient: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({ firstName: 'Asha', hospital: { name: 'Nanak General' } }),
    },
    patientInvitation: {
      findUnique: vi.fn().mockResolvedValue(
        opts.invitation === undefined
          ? {
              id: 'inv1',
              patientId: 'p1',
              email: 'asha@example.test',
              usedAt: null,
              revokedAt: null,
              expiresAt: new Date(Date.now() + 3600_000),
            }
          : opts.invitation,
      ),
    },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const access = { getPatientInScope: vi.fn().mockResolvedValue(patientRow) };
  const audit = { record: vi.fn() };
  const email = {
    sendPatientInvitation: vi.fn().mockResolvedValue(undefined),
    sendAccountActivated: vi.fn().mockResolvedValue(undefined),
  };
  const config = {
    APP_WEB_URL: 'http://localhost:3000',
    EMAIL_DELIVERY_MODE: 'log',
    NODE_ENV: 'development',
    ...opts.config,
  } as AppConfig;
  const service = new InvitationsService(
    prisma as unknown as PrismaService,
    access as unknown as AccessService,
    audit as unknown as AuditService,
    email as unknown as EmailService,
    config,
  );
  return { service, prisma, tx, access, audit, email };
}

describe('InvitationsService.send', () => {
  it('stores only the token hash and emails the raw token', async () => {
    const { service, tx, email, audit } = setup();
    const result = await service.send(receptionist, 'p1');

    const stored = tx.patientInvitation.create.mock.calls[0]![0].data;
    const sentUrl: string = email.sendPatientInvitation.mock.calls[0]![1].activateUrl;
    const rawToken = decodeURIComponent(new URL(sentUrl).searchParams.get('token')!);

    expect(stored.tokenHash).toBe(hashToken(rawToken));
    expect(stored.tokenHash).not.toContain(rawToken);
    expect(tx.patientInvitation.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { patientId: 'p1', usedAt: null, revokedAt: null } }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'invitation.send', resourceId: 'inv1' }),
      tx,
    );
    expect(result.emailSent).toBe(true);
    expect(result.devActivationUrl).toBe(sentUrl);
  });

  it('never returns the activation link outside local log mode', async () => {
    const { service } = setup({ config: { EMAIL_DELIVERY_MODE: 'resend' } });
    const result = await service.send(receptionist, 'p1');
    expect(result.devActivationUrl).toBeUndefined();

    const prod = setup({ config: { NODE_ENV: 'production' } });
    expect((await prod.service.send(receptionist, 'p1')).devActivationUrl).toBeUndefined();
  });

  it('refuses patients who already have portal access', async () => {
    const { service, access } = setup();
    access.getPatientInScope.mockResolvedValue({ ...patientRow, userId: 'u1' });
    await expect(service.send(receptionist, 'p1')).rejects.toBeInstanceOf(ConflictError);
  });

  it('keeps the invitation when the email provider fails', async () => {
    const { service, email } = setup();
    email.sendPatientInvitation.mockRejectedValue(new Error('down'));
    const result = await service.send(receptionist, 'p1');
    expect(result.emailSent).toBe(false);
  });
});

describe('InvitationsService.activate', () => {
  it('creates the login, links the patient and consumes the invitation', async () => {
    const { service, tx, email } = setup();
    await expect(service.activate('t'.repeat(43), 'Sup3rSecretPw')).resolves.toEqual({ activated: true });

    expect(tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ email: 'asha@example.test', emailVerified: true }) }),
    );
    const account = tx.account.create.mock.calls[0]![0].data;
    expect(account).toMatchObject({ userId: 'u9', accountId: 'u9', providerId: 'credential' });
    expect(account.password).not.toBe('Sup3rSecretPw');
    expect(tx.patient.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { userId: 'u9' } });
    expect(email.sendAccountActivated).toHaveBeenCalled();
  });

  it('rejects unknown, used, revoked and expired tokens', async () => {
    await expect(setup({ invitation: null }).service.activate('x'.repeat(43), 'Sup3rSecretPw')).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const base = { id: 'i', patientId: 'p1', email: 'a@b.test', expiresAt: new Date(Date.now() + 1000) };
    for (const invitation of [
      { ...base, usedAt: new Date(), revokedAt: null },
      { ...base, usedAt: null, revokedAt: new Date() },
      { ...base, usedAt: null, revokedAt: null, expiresAt: new Date(Date.now() - 1000) },
    ]) {
      await expect(setup({ invitation }).service.activate('x'.repeat(43), 'Sup3rSecretPw')).rejects.toBeInstanceOf(
        DomainValidationError,
      );
    }
  });

  it('loses the race cleanly when another request claimed the token first', async () => {
    const { service, tx } = setup();
    tx.patientInvitation.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.activate('t'.repeat(43), 'Sup3rSecretPw')).rejects.toBeInstanceOf(DomainValidationError);
    expect(tx.user.create).not.toHaveBeenCalled();
  });
});
