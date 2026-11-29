import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  CareRelationshipRequiredError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AccessService } from './access.service.js';

const user = (role: AuthenticatedUser['role'], extra: Partial<AuthenticatedUser> = {}) =>
  ({ id: 'u1', email: 'x@y.test', role, hospitalId: 'h1', patientId: null, ...extra }) as AuthenticatedUser;

function setup(patientFindFirst: ReturnType<typeof vi.fn>, wardIds: string[] = []) {
  const prisma = {
    patient: { findFirst: patientFindFirst },
    staffMembership: { findFirst: vi.fn().mockResolvedValue({ wardIds }) },
    encounter: { findFirst: vi.fn() },
  };
  return { prisma, service: new AccessService(prisma as unknown as PrismaService) };
}

describe('AccessService', () => {
  it('refuses tenant data without a hospital', () => {
    const { service } = setup(vi.fn());
    expect(() => service.requireHospital(user('SUPER_ADMIN', { hospitalId: null }))).toThrow(
      ForbiddenError,
    );
  });

  it('scopes patient lookups to the session hospital', async () => {
    const findFirst = vi.fn().mockResolvedValue({ id: 'p1' });
    const { service } = setup(findFirst);
    await service.getPatientInScope(user('RECEPTIONIST'), 'p1');
    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'p1', hospitalId: 'h1', deletedAt: null } });
  });

  it('hides patients from other hospitals as not found', async () => {
    const { service } = setup(vi.fn().mockResolvedValue(null));
    await expect(service.getPatientInScope(user('RECEPTIONIST'), 'p2')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('lets patients load only themselves', async () => {
    const { service } = setup(vi.fn().mockResolvedValue({ id: 'p2' }));
    await expect(
      service.getPatientInScope(user('PATIENT', { patientId: 'p1' }), 'p2'),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('requires a care relationship for doctors', async () => {
    const findFirst = vi.fn().mockResolvedValueOnce({ id: 'p1' }).mockResolvedValueOnce(null);
    const { service } = setup(findFirst);
    await expect(service.assertCanAccessPatient(user('DOCTOR'), 'p1')).rejects.toBeInstanceOf(
      CareRelationshipRequiredError,
    );
  });

  it('allows doctors with a relationship', async () => {
    const { service } = setup(vi.fn().mockResolvedValue({ id: 'p1' }));
    await expect(service.assertCanAccessPatient(user('DOCTOR'), 'p1')).resolves.toEqual({ id: 'p1' });
  });

  it('does not require a relationship for pharmacists', async () => {
    const findFirst = vi.fn().mockResolvedValue({ id: 'p1' });
    const { service } = setup(findFirst);
    await service.assertCanAccessPatient(user('PHARMACIST'), 'p1');
    expect(findFirst).toHaveBeenCalledTimes(1);
  });

  it('includes ward admissions for nurses with wards', async () => {
    const { service } = setup(vi.fn(), ['w1']);
    const where = await service.careWhere(user('NURSE'), 'h1');
    expect(JSON.stringify(where)).toContain('w1');
  });

  it('gives nurses without wards only the care team rule', async () => {
    const { service } = setup(vi.fn(), []);
    const where = await service.careWhere(user('NURSE'), 'h1');
    expect((where.OR as unknown[]).length).toBe(1);
  });
});
