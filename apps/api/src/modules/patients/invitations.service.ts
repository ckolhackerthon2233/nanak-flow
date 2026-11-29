import { Inject, Injectable, Logger } from '@nestjs/common';
import { hashPassword } from 'better-auth/crypto';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { generateToken, hashToken } from '../../common/crypto/tokens.js';
import {
  ConflictError,
  DomainValidationError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { EmailService } from '../../notifications/email/email.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';

export const INVITATION_TTL_HOURS = 72;

export interface InvitationResult {
  invitationId: string;
  expiresAt: Date;
  emailSent: boolean;
  /** Only in development with EMAIL_DELIVERY_MODE=log, so testers can activate without an inbox. */
  devActivationUrl?: string;
}

/**
 * Patient-portal invitations. The raw token exists only in the email link (and,
 * in local log mode, the API response to reception); the database holds its hash.
 */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Revokes earlier pending invitations and sends a fresh one. */
  async send(user: AuthenticatedUser, patientId: string): Promise<InvitationResult> {
    const patient = await this.access.getPatientInScope(user, patientId);
    if (patient.userId) throw new ConflictError('This patient already has portal access');
    if (!patient.email) throw new DomainValidationError('The patient has no email address on file');

    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: patient.hospitalId },
      select: { name: true },
    });
    const token = generateToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 3600_000);

    const invitation = await this.prisma.$transaction(async (tx) => {
      await tx.patientInvitation.updateMany({
        where: { patientId, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      const created = await tx.patientInvitation.create({
        data: {
          hospitalId: patient.hospitalId,
          patientId,
          email: patient.email!,
          tokenHash: hashToken(token),
          expiresAt,
          sentById: user.id,
        },
        select: { id: true },
      });
      await this.audit.record(
        {
          actor: user,
          action: 'invitation.send',
          resourceType: 'PatientInvitation',
          resourceId: created.id,
          patientId,
        },
        tx,
      );
      return created;
    });

    const activateUrl = `${this.config.APP_WEB_URL}/activate?token=${encodeURIComponent(token)}`;
    let emailSent = true;
    try {
      await this.email.sendPatientInvitation(
        patient.email,
        {
          name: patient.firstName,
          hospitalName: hospital.name,
          patientId: patient.mrn,
          activateUrl,
          expiresInHours: INVITATION_TTL_HOURS,
        },
        invitation.id,
      );
    } catch {
      emailSent = false;
      this.logger.warn(`Invitation ${invitation.id} saved but the email failed to send`);
    }

    const devMode = this.config.EMAIL_DELIVERY_MODE === 'log' && this.config.NODE_ENV !== 'production';
    return {
      invitationId: invitation.id,
      expiresAt,
      emailSent,
      ...(devMode ? { devActivationUrl: activateUrl } : {}),
    };
  }

  /** Public: tells the activation page whether a token is still usable. No PHI beyond a first name. */
  async preview(token: string) {
    const invitation = await this.findUsable(token);
    const patient = await this.prisma.patient.findUniqueOrThrow({
      where: { id: invitation.patientId },
      select: { firstName: true, hospital: { select: { name: true } } },
    });
    return {
      firstName: patient.firstName,
      hospitalName: patient.hospital.name,
      email: maskEmail(invitation.email),
      expiresAt: invitation.expiresAt,
    };
  }

  /** Public: consumes the invitation, creates the login and links it to the patient. */
  async activate(token: string, password: string) {
    const invitation = await this.findUsable(token);
    const passwordHash = await hashPassword(password);

    const result = await this.prisma.$transaction(async (tx) => {
      // Claim the invitation atomically so two concurrent submits cannot both succeed.
      const claimed = await tx.patientInvitation.updateMany({
        where: { id: invitation.id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new DomainValidationError('This activation link is no longer valid');

      const patient = await tx.patient.findUniqueOrThrow({
        where: { id: invitation.patientId },
        select: { id: true, firstName: true, lastName: true, userId: true, hospitalId: true, deletedAt: true },
      });
      if (patient.userId || patient.deletedAt) {
        throw new ConflictError('This patient already has portal access');
      }
      const existing = await tx.user.findUnique({ where: { email: invitation.email }, select: { id: true } });
      if (existing) throw new ConflictError('An account with this email already exists');

      const user = await tx.user.create({
        data: {
          email: invitation.email,
          name: `${patient.firstName} ${patient.lastName}`,
          emailVerified: true,
        },
        select: { id: true },
      });
      await tx.account.create({
        data: { userId: user.id, accountId: user.id, providerId: 'credential', password: passwordHash },
      });
      await tx.patient.update({ where: { id: patient.id }, data: { userId: user.id } });
      await this.audit.record(
        {
          actor: { id: user.id, hospitalId: patient.hospitalId },
          action: 'invitation.activate',
          resourceType: 'PatientInvitation',
          resourceId: invitation.id,
          patientId: patient.id,
        },
        tx,
      );
      return { userId: user.id, hospitalId: patient.hospitalId, firstName: patient.firstName };
    });

    const hospital = await this.prisma.hospital.findUnique({
      where: { id: result.hospitalId },
      select: { name: true },
    });
    await this.email
      .sendAccountActivated(
        invitation.email,
        {
          name: result.firstName,
          hospitalName: hospital?.name ?? 'your hospital',
          loginUrl: `${this.config.APP_WEB_URL}/login`,
        },
        result.userId,
      )
      .catch(() => this.logger.warn('Account activated but the confirmation email failed'));

    return { activated: true };
  }

  private async findUsable(token: string) {
    const invitation = await this.prisma.patientInvitation.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!invitation) throw new NotFoundError('Invitation');
    if (invitation.usedAt) throw new DomainValidationError('This activation link has already been used');
    if (invitation.revokedAt) throw new DomainValidationError('This activation link was replaced by a newer one');
    if (invitation.expiresAt <= new Date()) throw new DomainValidationError('This activation link has expired');
    return invitation;
  }
}

function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}${'*'.repeat(Math.max(local.length - 1, 1))}@${domain}`;
}
