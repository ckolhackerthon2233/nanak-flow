import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasAllPermissions, type Permission } from '@nanak-flow/shared';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { PERMISSIONS_KEY } from '../common/decorators/require-permissions.decorator.js';
import { ForbiddenError, UnauthenticatedError } from '../common/errors/domain-errors.js';

/**
 * Runs after AuthGuard and checks @RequirePermissions() against ROLE_PERMISSIONS.
 * Hospital scope and the clinical relationship are still checked in the services.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    const { user } = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!user) throw new UnauthenticatedError();
    if (!hasAllPermissions(user.role, required)) throw new ForbiddenError();
    return true;
  }
}
