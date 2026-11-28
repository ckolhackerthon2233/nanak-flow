import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError } from '../common/errors/domain-errors.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { type SessionLookup, SessionService } from './session.service.js';

const sessionUser = { id: 'user-1', email: 'someone@demo.nanakflow.test' };

function setup(session: { user: typeof sessionUser } | null) {
  const auth: SessionLookup = { api: { getSession: vi.fn().mockResolvedValue(session) } };
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue({ platformRole: null }) },
    staffMembership: { findFirst: vi.fn().mockResolvedValue(null) },
    patient: { findFirst: vi.fn().mockResolvedValue(null) },
  };
  const service = new SessionService(auth, prisma as unknown as PrismaService);
  return { service, prisma };
}

describe('SessionService', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup({ user: sessionUser });
  });

  it('returns null without a session', async () => {
    const { service, prisma } = setup(null);
    await expect(service.resolve({})).resolves.toBeNull();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('resolves a platform super admin without a hospital', async () => {
    ctx.prisma.user.findUnique.mockResolvedValue({ platformRole: 'SUPER_ADMIN' });
    await expect(ctx.service.resolve({})).resolves.toEqual({
      ...sessionUser,
      role: 'SUPER_ADMIN',
      hospitalId: null,
      patientId: null,
    });
  });

  it('takes role and hospital from the active staff membership', async () => {
    ctx.prisma.staffMembership.findFirst.mockResolvedValue({ role: 'DOCTOR', hospitalId: 'h-1' });
    await expect(ctx.service.resolve({})).resolves.toEqual({
      ...sessionUser,
      role: 'DOCTOR',
      hospitalId: 'h-1',
      patientId: null,
    });
    expect(ctx.prisma.staffMembership.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', isActive: true } }),
    );
  });

  it('resolves a patient from the linked, non-deleted patient record', async () => {
    ctx.prisma.patient.findFirst.mockResolvedValue({ id: 'p-1', hospitalId: 'h-1' });
    await expect(ctx.service.resolve({})).resolves.toEqual({
      ...sessionUser,
      role: 'PATIENT',
      hospitalId: 'h-1',
      patientId: 'p-1',
    });
    expect(ctx.prisma.patient.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', deletedAt: null } }),
    );
  });

  it('denies an account with no role anywhere', async () => {
    await expect(ctx.service.resolve({})).rejects.toBeInstanceOf(ForbiddenError);
  });
});
