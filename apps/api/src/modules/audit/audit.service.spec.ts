import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from './audit.service.js';

describe('AuditService', () => {
  it('writes the actor hospital and resource', async () => {
    const create = vi.fn().mockResolvedValue({});
    const service = new AuditService({ auditLog: { create } } as unknown as PrismaService);
    await service.record({
      actor: { id: 'u1', hospitalId: 'h1' },
      action: 'patient.read',
      resourceType: 'Patient',
      resourceId: 'p1',
      patientId: 'p1',
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: 'u1',
        hospitalId: 'h1',
        action: 'patient.read',
        resourceId: 'p1',
        patientId: 'p1',
      }),
    });
  });

  it('uses the transaction client when given one', async () => {
    const outer = vi.fn();
    const inner = vi.fn().mockResolvedValue({});
    const service = new AuditService({ auditLog: { create: outer } } as unknown as PrismaService);
    await service.record(
      { actor: null, hospitalId: 'h1', action: 'x', resourceType: 'Y' },
      { auditLog: { create: inner } } as never,
    );
    expect(inner).toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();
  });

  it('recordSafely swallows write failures', async () => {
    const create = vi.fn().mockRejectedValue(new Error('db down'));
    const service = new AuditService({ auditLog: { create } } as unknown as PrismaService);
    await expect(
      service.recordSafely({ actor: null, action: 'x', resourceType: 'Y' }),
    ).resolves.toBeUndefined();
  });
});
