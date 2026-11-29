import type { Role } from '@nanak-flow/shared';

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super admin',
  HOSPITAL_ADMIN: 'Hospital admin',
  RECEPTIONIST: 'Receptionist',
  DOCTOR: 'Doctor',
  NURSE: 'Nurse',
  LAB_TECHNICIAN: 'Lab technician',
  PHARMACIST: 'Pharmacist',
  BILLING_OFFICER: 'Billing officer',
  PATIENT: 'Patient',
};

/** Up to two initials for an avatar, e.g. "Amara Okafor" becomes "AO". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]!.charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1]!.charAt(0) : '';
  return (first + last).toUpperCase();
}
