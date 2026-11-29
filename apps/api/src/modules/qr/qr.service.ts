import { Injectable, Logger } from '@nestjs/common';
import { parseQrToken, QR_PAYLOAD_PREFIX, QR_TOKEN_TTL_SECONDS } from '@nanak-flow/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { generateToken, hashToken } from '../../common/crypto/tokens.js';
import { DomainValidationError, ForbiddenError } from '../../common/errors/domain-errors.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

/** One message for every failure so a scanner learns nothing about tokens it does not own. */
export const QR_INVALID_MESSAGE =
  'This QR code is invalid, expired or already used. Ask the patient to show the current code.';

export type ScanFailureReason = 'malformed' | 'unknown' | 'other_hospital' | 'expired' | 'used' | 'patient_inactive';

const STAFF_ROLES = new Set([
  'RECEPTIONIST',
  'DOCTOR',
  'NURSE',
  'LAB_TECHNICIAN',
  'PHARMACIST',
  'BILLING_OFFICER',
]);

const ROLE_LABEL: Record<string, string> = {
  RECEPTIONIST: 'reception',
  DOCTOR: 'a doctor',
  NURSE: 'nursing staff',
  LAB_TECHNICIAN: 'the laboratory',
  PHARMACIST: 'the pharmacy',
  BILLING_OFFICER: 'billing',
};

function startOfDay(d: Date) {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  return s;
}

@Injectable()
export class QrService {
  private readonly logger = new Logger(QrService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Issues a fresh 30-second token for the signed-in patient and retires any
   * earlier unused one, so only the code currently on screen works.
   */
  async issue(user: AuthenticatedUser) {
    const { patientId, hospitalId } = this.access.requirePatientSelf(user);
    const token = generateToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + QR_TOKEN_TTL_SECONDS * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.patientQrToken.updateMany({
        where: { patientId, usedAt: null, expiresAt: { gt: now } },
        data: { expiresAt: now },
      });
      // Housekeeping: drop this patient's tokens that expired more than a day ago.
      await tx.patientQrToken.deleteMany({
        where: { patientId, expiresAt: { lt: new Date(now.getTime() - 86_400_000) } },
      });
      await tx.patientQrToken.create({
        data: { hospitalId, patientId, tokenHash: hashToken(token), expiresAt },
      });
    });

    return {
      payload: `${QR_PAYLOAD_PREFIX}${token}`,
      expiresAt,
      ttlSeconds: QR_TOKEN_TTL_SECONDS,
    };
  }

  /**
   * Resolves a scanned payload. The claim is a single conditional UPDATE, so a
   * token can be redeemed once, only before it expires and only by staff in
   * the patient's hospital. Every outcome is audited.
   */
  async scan(user: AuthenticatedUser, payload: string) {
    if (!STAFF_ROLES.has(user.role)) throw new ForbiddenError();
    const hospitalId = this.access.requireHospital(user);

    const token = parseQrToken(payload);
    if (!token) return this.fail(user, 'malformed');

    const tokenHash = hashToken(token);
    const now = new Date();
    const claimed = await this.prisma.patientQrToken.updateMany({
      where: { tokenHash, hospitalId, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now, usedById: user.id },
    });

    if (claimed.count === 0) {
      const row = await this.prisma.patientQrToken.findUnique({
        where: { tokenHash },
        select: { hospitalId: true, usedAt: true, patientId: true },
      });
      const reason: ScanFailureReason = !row
        ? 'unknown'
        : row.hospitalId !== hospitalId
          ? 'other_hospital'
          : row.usedAt
            ? 'used'
            : 'expired';
      // Only link the patient in the audit row when they belong to this hospital.
      return this.fail(user, reason, reason === 'other_hospital' ? null : (row?.patientId ?? null));
    }

    const token$ = await this.prisma.patientQrToken.findUniqueOrThrow({
      where: { tokenHash },
      select: { id: true, patientId: true },
    });

    const patient = await this.prisma.patient.findFirst({
      where: { id: token$.patientId, hospitalId, deletedAt: null },
      select: {
        id: true,
        mrn: true,
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        sex: true,
        userId: true,
      },
    });
    if (!patient) return this.fail(user, 'patient_inactive', token$.patientId);

    const view = await this.buildView(user, hospitalId, patient.id);

    await this.audit.record({
      actor: user,
      action: 'patient_qr.scan',
      resourceType: 'patient_qr_token',
      resourceId: token$.id,
      patientId: patient.id,
      metadata: { outcome: 'success', role: user.role, sections: Object.keys(view) },
    });

    if (patient.userId) {
      try {
        await this.notifications.notify({
          hospitalId,
          userId: patient.userId,
          type: 'qr.scanned',
          title: 'Your QR code was scanned',
          body: `Your record was opened by ${ROLE_LABEL[user.role] ?? 'hospital staff'}.`,
          link: '/portal/patient/privacy',
        });
      } catch {
        this.logger.warn(`Could not notify patient about QR scan ${token$.id}`);
      }
    }

    const { userId: _userId, ...identity } = patient;
    return { patient: identity, scannedAt: now, ...view };
  }

  private async fail(user: AuthenticatedUser, reason: ScanFailureReason, patientId: string | null = null): Promise<never> {
    await this.audit.recordSafely({
      actor: user,
      action: 'patient_qr.scan_failed',
      resourceType: 'patient_qr_token',
      patientId,
      metadata: { outcome: 'failure', reason, role: user.role },
    });
    throw new DomainValidationError(QR_INVALID_MESSAGE, { reason: reason === 'expired' || reason === 'used' ? reason : 'invalid' });
  }

  /** Only what the scanning role needs at the point of care. */
  private async buildView(user: AuthenticatedUser, hospitalId: string, patientId: string) {
    const safety = () =>
      this.prisma.patient.findUniqueOrThrow({
        where: { id: patientId },
        select: {
          bloodGroup: true,
          allergies: {
            where: { deletedAt: null },
            select: { id: true, substance: true, reaction: true, severity: true },
          },
        },
      });

    switch (user.role) {
      case 'RECEPTIONIST': {
        const now = new Date();
        const dayStart = startOfDay(now);
        const dayEnd = new Date(dayStart.getTime() + 86_400_000);
        const [contact, appointmentsToday] = await Promise.all([
          this.prisma.patient.findUniqueOrThrow({
            where: { id: patientId },
            select: { phone: true, email: true, insuranceProvider: true },
          }),
          this.prisma.appointment.findMany({
            where: { hospitalId, patientId, scheduledAt: { gte: dayStart, lt: dayEnd } },
            orderBy: { scheduledAt: 'asc' },
            select: {
              id: true,
              scheduledAt: true,
              status: true,
              doctor: { select: { name: true } },
              department: { select: { name: true } },
            },
          }),
        ]);
        return { contact, appointmentsToday };
      }
      case 'DOCTOR':
      case 'NURSE': {
        const careRelationship = await this.access.hasCareRelationship(user, patientId);
        const clinical = await safety();
        const activeEncounters = careRelationship
          ? await this.prisma.encounter.findMany({
              where: { hospitalId, patientId, deletedAt: null, status: { in: ['CHECKED_IN', 'IN_PROGRESS'] } },
              orderBy: { startedAt: 'desc' },
              select: { id: true, type: true, status: true, startedAt: true },
            })
          : [];
        return { careRelationship, clinical, activeEncounters };
      }
      case 'PHARMACIST': {
        const [clinical, activePrescriptions] = await Promise.all([
          safety(),
          this.prisma.prescription.findMany({
            where: { hospitalId, patientId, status: { in: ['ACTIVE', 'PARTIALLY_DISPENSED'] } },
            orderBy: { prescribedAt: 'desc' },
            select: { id: true, status: true, prescribedAt: true, _count: { select: { items: true } } },
          }),
        ]);
        return { clinical, activePrescriptions };
      }
      case 'LAB_TECHNICIAN': {
        const pendingLabOrders = await this.prisma.labOrder.findMany({
          where: { hospitalId, patientId, status: { in: ['ORDERED', 'COLLECTED', 'IN_PROGRESS'] } },
          orderBy: { orderedAt: 'asc' },
          select: {
            id: true,
            status: true,
            priority: true,
            orderedAt: true,
            labTest: { select: { name: true } },
          },
        });
        return { pendingLabOrders };
      }
      case 'BILLING_OFFICER': {
        const [coverage, openInvoices] = await Promise.all([
          this.prisma.patient.findUniqueOrThrow({
            where: { id: patientId },
            select: { insuranceProvider: true, insurancePolicyNumber: true },
          }),
          this.prisma.invoice.findMany({
            where: { hospitalId, patientId, status: { in: ['ISSUED', 'PARTIALLY_PAID'] } },
            orderBy: { issuedAt: 'desc' },
            select: { id: true, number: true, status: true, total: true, currency: true, issuedAt: true },
          }),
        ]);
        return { coverage, openInvoices };
      }
      default:
        throw new ForbiddenError();
    }
  }
}
