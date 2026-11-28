/**
 * Every role in the system. Staff roles are always scoped to a hospital through
 * a staff membership. PATIENT is a patient-portal account linked to one patient.
 */
export const ROLES = [
  'SUPER_ADMIN',
  'HOSPITAL_ADMIN',
  'RECEPTIONIST',
  'DOCTOR',
  'NURSE',
  'LAB_TECHNICIAN',
  'PHARMACIST',
  'BILLING_OFFICER',
  'PATIENT',
] as const;

export type Role = (typeof ROLES)[number];
export type StaffRole = Exclude<Role, 'PATIENT'>;

export const STAFF_ROLES = ROLES.filter((role): role is StaffRole => role !== 'PATIENT');

/** Portals in the web app and the roles allowed into each one. */
export const PORTAL_ROLES = {
  admin: ['SUPER_ADMIN', 'HOSPITAL_ADMIN'],
  reception: ['RECEPTIONIST'],
  doctor: ['DOCTOR'],
  nursing: ['NURSE'],
  laboratory: ['LAB_TECHNICIAN'],
  pharmacy: ['PHARMACIST'],
  billing: ['BILLING_OFFICER'],
  patient: ['PATIENT'],
} as const satisfies Record<string, readonly Role[]>;

export type Portal = keyof typeof PORTAL_ROLES;

export function canAccessPortal(role: Role, portal: Portal): boolean {
  return (PORTAL_ROLES[portal] as readonly Role[]).includes(role);
}
