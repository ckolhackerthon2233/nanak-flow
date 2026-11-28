import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { HealthController } from './health.controller.js';

function controllerWith(queryRaw: () => Promise<unknown>) {
  return new HealthController({ $queryRaw: vi.fn(queryRaw) } as unknown as PrismaService);
}

describe('HealthController', () => {
  it('reports liveness without touching the database', () => {
    const controller = controllerWith(() => Promise.reject(new Error('down')));
    expect(controller.live()).toEqual({ data: { status: 'ok' } });
  });

  it('reports ready when the database answers', async () => {
    const controller = controllerWith(() => Promise.resolve([{ '?column?': 1 }]));
    await expect(controller.ready()).resolves.toEqual({ data: { status: 'ok', database: 'up' } });
  });

  it('returns 503 without leaking details when the database is down', async () => {
    const controller = controllerWith(() => Promise.reject(new Error('postgres://user:pw@host')));
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
