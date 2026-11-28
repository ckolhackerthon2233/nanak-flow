import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { IncomingHttpHeaders } from 'node:http';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator.js';
import { UnauthenticatedError } from '../common/errors/domain-errors.js';
import { SessionService } from './session.service.js';

type AuthRequest = { headers: IncomingHttpHeaders; user?: AuthenticatedUser };

/** Global guard: every HTTP route needs a session unless it is marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const user = await this.sessions.resolve(request.headers);
    if (!user) throw new UnauthenticatedError();
    request.user = user;
    return true;
  }
}
