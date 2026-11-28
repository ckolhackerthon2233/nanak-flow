import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Role } from '@nanak-flow/shared';
import { UnauthenticatedError } from '../errors/domain-errors.js';

/**
 * Attached to the request by AuthGuard (backend prompt 02).
 * `hospitalId` always comes from the staff membership, never from client input.
 */
export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
  hospitalId: string | null;
  patientId: string | null;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!request.user) throw new UnauthenticatedError();
    return request.user;
  },
);
