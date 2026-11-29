import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  CareRelationshipRequiredError,
  ForbiddenError,
  NotFoundError,
} from '../../common/errors/domain-errors.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/** Roles that may only see patients they have a clinical relationship with. */
const CARE_SCOPED_ROLES = new Set(['DOCTOR', 'NURSE']);

/**
 * Central place for the checks that sit on top of RBAC: hospital scope (always
 * from the session), the clinical relationship for doctors and nurses, and
 * self-only access for patients.
 */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** The caller's hospital. Staff without one (super admins) cannot touch tenant data. */
  requireHospital(user: AuthenticatedUser): string {
    if (!user.hospitalId) throw new ForbiddenError('Select a hospital to continue');
    return user.hospitalId;
  }

  /** The caller's own patient id; only for the patient portal. */
  requirePatientSelf(user: AuthenticatedUser): { patientId: string; hospitalId: string } {
    if (user.role !== 'PATIENT' || !user.patientId || !user.hospitalId) throw new ForbiddenError();
    return { patientId: user.patientId, hospitalId: user.hospitalId };
  }

  /**
   * Loads a live patient in the caller's hospital. Patients in other hospitals
   * and soft-deleted ones look like they do not exist.
   */
  async getPatientInScope(user: AuthenticatedUser, patientId: string) {
    const hospitalId = this.requireHospital(user);
    if (user.role === 'PATIENT' && user.patientId !== patientId) throw new NotFoundError('Patient');
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, hospitalId, deletedAt: null },
    });
    if (!patient) throw new NotFoundError('Patient');
    return patient;
  }

  /** Scope check plus, for doctors and nurses, a current care relationship. */
  async assertCanAccessPatient(user: AuthenticatedUser, patientId: string) {
    const patient = await this.getPatientInScope(user, patientId);
    if (CARE_SCOPED_ROLES.has(user.role) && !(await this.hasCareRelationship(user, patientId))) {
      throw new CareRelationshipRequiredError();
    }
    return patient;
  }

  async hasCareRelationship(user: AuthenticatedUser, patientId: string): Promise<boolean> {
    if (!CARE_SCOPED_ROLES.has(user.role)) return false;
    const hospitalId = this.requireHospital(user);
    const where = await this.careWhere(user, hospitalId);
    const match = await this.prisma.patient.findFirst({
      where: { AND: [{ id: patientId, hospitalId, deletedAt: null }, where] },
      select: { id: true },
    });
    return match !== null;
  }

  /**
   * Prisma filter for "patients this clinician currently cares for", so list
   * endpoints apply the same rule as single-record checks. Other roles get no
   * extra filter (hospital scope is applied by the caller).
   */
  async careWhere(user: AuthenticatedUser, hospitalId: string): Promise<Prisma.PatientWhereInput> {
    const now = new Date();
    const careTeam: Prisma.PatientWhereInput = {
      careTeamAssignments: {
        some: {
          hospitalId,
          staffId: user.id,
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
      },
    };

    if (user.role === 'DOCTOR') {
      return {
        OR: [
          careTeam,
          { encounters: { some: { hospitalId, attendingId: user.id, deletedAt: null } } },
          {
            // A patient's own request does not open their record until reception confirms it.
            appointments: {
              some: { hospitalId, doctorId: user.id, status: { notIn: ['REQUESTED', 'CANCELLED', 'NO_SHOW'] } },
            },
          },
        ],
      };
    }

    if (user.role === 'NURSE') {
      const membership = await this.prisma.staffMembership.findFirst({
        where: { userId: user.id, hospitalId, isActive: true },
        select: { wardIds: true },
      });
      const wardIds = membership?.wardIds ?? [];
      const wardRule: Prisma.PatientWhereInput[] = wardIds.length
        ? [
            {
              encounters: {
                some: {
                  hospitalId,
                  deletedAt: null,
                  admission: { is: { wardId: { in: wardIds }, dischargedAt: null } },
                },
              },
            },
          ]
        : [];
      return { OR: [careTeam, ...wardRule] };
    }

    return {};
  }

  /** Loads an encounter in scope and checks access to its patient. */
  async getEncounterForCare(user: AuthenticatedUser, encounterId: string) {
    const hospitalId = this.requireHospital(user);
    const encounter = await this.prisma.encounter.findFirst({
      where: { id: encounterId, hospitalId, deletedAt: null },
    });
    if (!encounter) throw new NotFoundError('Encounter');
    await this.assertCanAccessPatient(user, encounter.patientId);
    return encounter;
  }
}
