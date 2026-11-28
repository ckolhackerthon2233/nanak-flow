import { Inject, Injectable } from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';
import { fromNodeHeaders } from 'better-auth/node';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { ForbiddenError } from '../common/errors/domain-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AUTH } from './auth.factory.js';

/** The part of Better Auth this service needs. Keeps the service easy to test. */
export interface SessionLookup {
  api: {
    getSession(input: {
      headers: Headers;
    }): Promise<{ user: { id: string; email: string } } | null>;
  };
}

/**
 * Turns a Better Auth session into the AuthenticatedUser used by guards and services.
 * Role and hospital come from the database (platform role, staff membership or the
 * linked patient record), never from the request.
 */
@Injectable()
export class SessionService {
  constructor(
    @Inject(AUTH) private readonly auth: SessionLookup,
    private readonly prisma: PrismaService,
  ) {}

  /** Returns null when there is no valid session. Throws 403 when the account has no access. */
  async resolve(headers: IncomingHttpHeaders): Promise<AuthenticatedUser | null> {
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(headers) });
    if (!session) return null;

    const { id, email } = session.user;
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { platformRole: true },
    });
    if (user?.platformRole === 'SUPER_ADMIN') {
      return { id, email, role: 'SUPER_ADMIN', hospitalId: null, patientId: null };
    }

    const membership = await this.prisma.staffMembership.findFirst({
      where: { userId: id, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { role: true, hospitalId: true },
    });
    if (membership) {
      return {
        id,
        email,
        role: membership.role,
        hospitalId: membership.hospitalId,
        patientId: null,
      };
    }

    const patient = await this.prisma.patient.findFirst({
      where: { userId: id, deletedAt: null },
      select: { id: true, hospitalId: true },
    });
    if (patient) {
      return { id, email, role: 'PATIENT', hospitalId: patient.hospitalId, patientId: patient.id };
    }

    throw new ForbiddenError('This account is not linked to a hospital');
  }
}
