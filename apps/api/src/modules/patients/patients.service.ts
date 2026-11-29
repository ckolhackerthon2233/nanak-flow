import { Injectable } from '@nestjs/common';
import { isProfileComplete, type RegisterPatient, type UpdateMyProfile } from '@nanak-flow/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ConflictError, NotFoundError } from '../../common/errors/domain-errors.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RealtimeEvent, rooms } from '../../realtime/realtime.events.js';
import { RealtimeService } from '../../realtime/realtime.service.js';
import { AccessService } from '../access/access.service.js';
import { AuditService } from '../audit/audit.service.js';
import { type InvitationResult, InvitationsService } from './invitations.service.js';

const MRN_ATTEMPTS = 5;

export const patientSummarySelect = {
  id: true,
  mrn: true,
  firstName: true,
  lastName: true,
  dateOfBirth: true,
  sex: true,
  phone: true,
  email: true,
  userId: true,
  createdAt: true,
} satisfies Prisma.PatientSelect;

/** `<CODE>-<YEAR>-<000001>`: readable, unique per hospital, never derived from PHI. */
export function formatMrn(hospitalCode: string, year: number, sequence: number): string {
  return `${hospitalCode.toUpperCase()}-${year}-${String(sequence).padStart(6, '0')}`;
}

/** What the patient portal shows on "My details". No internal ids beyond the patient's own. */
const selfProfileSelect = {
  id: true,
  mrn: true,
  firstName: true,
  lastName: true,
  dateOfBirth: true,
  sex: true,
  phone: true,
  email: true,
  address: true,
  bloodGroup: true,
  insuranceProvider: true,
  insurancePolicyNumber: true,
  emergencyContacts: {
    select: { name: true, relationship: true, phone: true },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.PatientSelect;

type SelfProfileRow = Prisma.PatientGetPayload<{ select: typeof selfProfileSelect }>;

function toSelfProfile(row: SelfProfileRow) {
  return { ...row, complete: isProfileComplete(row) };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
    private readonly invitations: InvitationsService,
  ) {}

  async register(user: AuthenticatedUser, input: RegisterPatient) {
    const hospitalId = this.access.requireHospital(user);
    const hospital = await this.prisma.hospital.findUniqueOrThrow({
      where: { id: hospitalId },
      select: { code: true },
    });

    const duplicate = await this.prisma.patient.findFirst({
      where: { hospitalId, email: { equals: input.email, mode: 'insensitive' }, deletedAt: null },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictError('A patient with this email is already registered', { patientId: duplicate.id });
    }

    const patient = await this.createWithMrn(user, hospitalId, hospital.code, input);

    this.realtime.emitToRoom(rooms.hospital(hospitalId), RealtimeEvent.PatientRegistered, {
      patientId: patient.id,
    });

    let invitation: InvitationResult | null = null;
    if (input.sendInvitation) invitation = await this.invitations.send(user, patient.id);

    return { patient, invitation };
  }

  /** Allocates the next MRN and writes everything in one transaction; retries on a race. */
  private async createWithMrn(
    user: AuthenticatedUser,
    hospitalId: string,
    hospitalCode: string,
    input: RegisterPatient,
  ) {
    const year = new Date().getUTCFullYear();
    const prefix = `${hospitalCode.toUpperCase()}-${year}-`;

    for (let attempt = 0; attempt < MRN_ATTEMPTS; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const count = await tx.patient.count({ where: { hospitalId, mrn: { startsWith: prefix } } });
          const mrn = formatMrn(hospitalCode, year, count + 1 + attempt);
          const created = await tx.patient.create({
            data: {
              hospitalId,
              mrn,
              firstName: input.firstName,
              lastName: input.lastName,
              dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00.000Z`),
              sex: input.sex,
              phone: input.phone ?? null,
              email: input.email,
              address: input.address ?? null,
              bloodGroup: input.bloodGroup ?? null,
              insuranceProvider: input.insuranceProvider ?? null,
              insurancePolicyNumber: input.insurancePolicyNumber ?? null,
              ...(input.emergencyContact
                ? { emergencyContacts: { create: { hospitalId, ...input.emergencyContact } } }
                : {}),
              ...(input.allergies.length
                ? {
                    allergies: {
                      create: input.allergies.map((a) => ({
                        hospitalId,
                        substance: a.substance,
                        reaction: a.reaction ?? null,
                        severity: a.severity,
                      })),
                    },
                  }
                : {}),
            },
            select: patientSummarySelect,
          });
          await this.audit.record(
            {
              actor: user,
              action: 'patient.create',
              resourceType: 'Patient',
              resourceId: created.id,
              patientId: created.id,
              metadata: { allergyCount: input.allergies.length },
            },
            tx,
          );
          return created;
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw new ConflictError('Could not allocate a medical record number, please retry');
  }

  /** Search by name, MRN, phone or email. Doctors and nurses only see their patients. */
  async search(user: AuthenticatedUser, query: { q?: string; limit: number }) {
    const hospitalId = this.access.requireHospital(user);
    const care = await this.access.careWhere(user, hospitalId);
    const q = query.q?.trim();
    const terms = q ? q.split(/\s+/).slice(0, 3) : [];

    const where: Prisma.PatientWhereInput = {
      AND: [
        { hospitalId, deletedAt: null },
        care,
        ...terms.map(
          (term): Prisma.PatientWhereInput => ({
            OR: [
              { firstName: { contains: term, mode: 'insensitive' } },
              { lastName: { contains: term, mode: 'insensitive' } },
              { mrn: { contains: term, mode: 'insensitive' } },
              { phone: { contains: term } },
              { email: { contains: term, mode: 'insensitive' } },
            ],
          }),
        ),
      ],
    };

    const patients = await this.prisma.patient.findMany({
      where,
      orderBy: q ? [{ lastName: 'asc' }, { firstName: 'asc' }] : { createdAt: 'desc' },
      take: query.limit,
      select: patientSummarySelect,
    });

    await this.audit.recordSafely({
      actor: user,
      action: 'patient.search',
      resourceType: 'Patient',
      metadata: { resultCount: patients.length, hasQuery: Boolean(q) },
    });
    return patients;
  }

  /** Demographics, contacts, allergies and portal status. Clinical data lives in other modules. */
  async getDetail(user: AuthenticatedUser, patientId: string) {
    await this.access.assertCanAccessPatient(user, patientId);
    const patient = await this.prisma.patient.findUniqueOrThrow({
      where: { id: patientId },
      select: {
        ...patientSummarySelect,
        address: true,
        bloodGroup: true,
        insuranceProvider: true,
        insurancePolicyNumber: true,
        emergencyContacts: { select: { id: true, name: true, relationship: true, phone: true } },
        allergies: {
          where: { deletedAt: null },
          select: { id: true, substance: true, reaction: true, severity: true },
          orderBy: { createdAt: 'asc' },
        },
        invitations: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, createdAt: true, expiresAt: true, usedAt: true, revokedAt: true },
        },
      },
    });

    await this.audit.record({
      actor: user,
      action: 'patient.read',
      resourceType: 'Patient',
      resourceId: patientId,
      patientId,
    });

    const { invitations, ...rest } = patient;
    const latest = invitations[0];
    return {
      ...rest,
      portal: {
        active: Boolean(patient.userId),
        invitation: latest
          ? {
              id: latest.id,
              sentAt: latest.createdAt,
              expiresAt: latest.expiresAt,
              status: latest.usedAt
                ? 'USED'
                : latest.revokedAt
                  ? 'REVOKED'
                  : latest.expiresAt <= new Date()
                    ? 'EXPIRED'
                    : 'PENDING',
            }
          : null,
      },
    };
  }

  /** The signed-in patient's own record. Scope comes from the session only. */
  async getSelf(user: AuthenticatedUser) {
    const { patientId, hospitalId } = this.access.requirePatientSelf(user);
    const row = await this.prisma.patient.findFirst({
      where: { id: patientId, hospitalId, deletedAt: null },
      select: selfProfileSelect,
    });
    if (!row) throw new NotFoundError('Patient');
    await this.audit.record({
      actor: user,
      action: 'patient.read_self',
      resourceType: 'Patient',
      resourceId: patientId,
      patientId,
    });
    return toSelfProfile(row);
  }

  /**
   * The patient keys in their contact details and emergency contact. The
   * primary emergency contact is replaced, never appended, so repeated saves
   * don't pile up rows.
   */
  async updateSelf(user: AuthenticatedUser, input: UpdateMyProfile) {
    const { patientId, hospitalId } = this.access.requirePatientSelf(user);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.patient.findFirst({
        where: { id: patientId, hospitalId, deletedAt: null },
        select: { id: true },
      });
      if (!existing) throw new NotFoundError('Patient');

      const contact = await tx.emergencyContact.findFirst({
        where: { patientId, hospitalId },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (contact) {
        await tx.emergencyContact.update({ where: { id: contact.id }, data: input.emergencyContact });
      } else {
        await tx.emergencyContact.create({ data: { hospitalId, patientId, ...input.emergencyContact } });
      }

      const row = await tx.patient.update({
        where: { id: patientId },
        data: {
          phone: input.phone,
          address: input.address,
          bloodGroup: input.bloodGroup ?? null,
          insuranceProvider: input.insuranceProvider ?? null,
          insurancePolicyNumber: input.insurancePolicyNumber ?? null,
        },
        select: selfProfileSelect,
      });

      // Field names only: the values are PHI and stay out of the audit metadata.
      await this.audit.record(
        {
          actor: user,
          action: 'patient.update_self',
          resourceType: 'Patient',
          resourceId: patientId,
          patientId,
          metadata: { fields: Object.keys(input).sort() },
        },
        tx,
      );
      return toSelfProfile(row);
    });
  }
}
