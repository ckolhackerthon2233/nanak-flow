import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator.js';
import { PERMISSIONS_KEY } from '../common/decorators/require-permissions.decorator.js';
import { ForbiddenError, UnauthenticatedError } from '../common/errors/domain-errors.js';
import { AuthGuard } from './auth.guard.js';
import { PermissionsGuard } from './permissions.guard.js';
import type { SessionService } from './session.service.js';

function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function reflectorWith(metadata: Record<string, unknown>): Reflector {
  const reflector = new Reflector();
  vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => metadata[key as string]);
  return reflector;
}

const doctor: AuthenticatedUser = {
  id: 'u-1',
  email: 'doctor@demo.nanakflow.test',
  role: 'DOCTOR',
  hospitalId: 'h-1',
  patientId: null,
};

describe('AuthGuard', () => {
  it('lets public routes through without a session lookup', async () => {
    const resolve = vi.fn();
    const guard = new AuthGuard(reflectorWith({ [IS_PUBLIC_KEY]: true }), {
      resolve,
    } as unknown as SessionService);
    await expect(guard.canActivate(contextFor({ headers: {} }))).resolves.toBe(true);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('rejects a request without a session', async () => {
    const guard = new AuthGuard(reflectorWith({}), {
      resolve: vi.fn().mockResolvedValue(null),
    } as unknown as SessionService);
    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toBeInstanceOf(
      UnauthenticatedError,
    );
  });

  it('attaches the resolved user to the request', async () => {
    const request: Record<string, unknown> = { headers: {} };
    const guard = new AuthGuard(reflectorWith({}), {
      resolve: vi.fn().mockResolvedValue(doctor),
    } as unknown as SessionService);
    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toEqual(doctor);
  });
});

describe('PermissionsGuard', () => {
  it('allows routes with no required permissions', () => {
    const guard = new PermissionsGuard(reflectorWith({}));
    expect(guard.canActivate(contextFor({}))).toBe(true);
  });

  it('allows a role that holds every required permission', () => {
    const guard = new PermissionsGuard(
      reflectorWith({ [PERMISSIONS_KEY]: ['medical_record:read', 'lab_order:create'] }),
    );
    expect(guard.canActivate(contextFor({ user: doctor }))).toBe(true);
  });

  it('denies a role missing a permission', () => {
    const guard = new PermissionsGuard(reflectorWith({ [PERMISSIONS_KEY]: ['payment:record'] }));
    expect(() => guard.canActivate(contextFor({ user: doctor }))).toThrow(ForbiddenError);
  });

  it('never gives a patient staff permissions', () => {
    const guard = new PermissionsGuard(reflectorWith({ [PERMISSIONS_KEY]: ['patient:read'] }));
    const patient = { ...doctor, role: 'PATIENT' as const, patientId: 'p-1' };
    expect(() => guard.canActivate(contextFor({ user: patient }))).toThrow(ForbiddenError);
  });
});
