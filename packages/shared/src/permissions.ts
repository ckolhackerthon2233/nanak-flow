import type { Role } from './roles.js';

/**
 * Permissions use the `resource:action` form. A permission only answers
 * "may this role ever do this?". The API must also check hospital scope and,
 * for clinical data, the clinical relationship to the patient (deny by default).
 *
 * `*:read_self` permissions belong to the PATIENT role and only ever apply to
 * the patient record linked to the signed-in account.
 */
export const PERMISSIONS = [
  'hospital:manage',
  'user:manage',
  'department:manage',
  'audit_log:read',
  'report:read',
  'patient:create',
  'patient:read',
  'patient:update',
  'patient:read_self',
  'patient:update_self',
  'patient_qr:issue',
  'patient_qr:revoke',
  'patient_qr:scan',
  'invitation:send',
  'medical_record:read',
  'medical_record:write',
  'medical_record:read_self',
  'vital_sign:write',
  'appointment:read',
  'appointment:manage',
  'appointment:read_self',
  'appointment:request_self',
  'lab_order:create',
  'lab_order:read',
  'lab_result:write',
  'lab_result:read',
  'lab_result:read_self',
  'lab_result:verify',
  'prescription:create',
  'prescription:read',
  'prescription:dispense',
  'prescription:read_self',
  'medication_admin:write',
  'nursing_note:write',
  'admission:manage',
  'inventory:manage',
  'invoice:create',
  'invoice:read',
  'invoice:read_self',
  'payment:record',
  'notification:read_self',
  'document:read_self',
  'consent:manage_self',
  'qr:display_self',
  'break_glass:use',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Every staff member can look up a patient's demographics and scan a patient QR code. */
const STAFF_BASE = ['patient:read', 'patient_qr:scan'] as const satisfies readonly Permission[];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: ['hospital:manage', 'user:manage', 'department:manage', 'audit_log:read', 'report:read'],
  HOSPITAL_ADMIN: [
    'user:manage',
    'department:manage',
    'audit_log:read',
    'report:read',
    'patient:read',
    'appointment:read',
  ],
  RECEPTIONIST: [
    ...STAFF_BASE,
    'patient:create',
    'patient:update',
    'patient_qr:issue',
    'patient_qr:revoke',
    'invitation:send',
    'appointment:read',
    'appointment:manage',
  ],
  DOCTOR: [
    ...STAFF_BASE,
    'medical_record:read',
    'medical_record:write',
    'vital_sign:write',
    'appointment:read',
    'appointment:manage',
    'lab_order:create',
    'lab_order:read',
    'lab_result:read',
    'prescription:create',
    'prescription:read',
    'break_glass:use',
  ],
  NURSE: [
    ...STAFF_BASE,
    'medical_record:read',
    'vital_sign:write',
    'appointment:read',
    'lab_result:read',
    'prescription:read',
    'medication_admin:write',
    'nursing_note:write',
    'admission:manage',
    'break_glass:use',
  ],
  LAB_TECHNICIAN: [...STAFF_BASE, 'lab_order:read', 'lab_result:write', 'lab_result:read', 'lab_result:verify'],
  PHARMACIST: [...STAFF_BASE, 'prescription:read', 'prescription:dispense', 'inventory:manage'],
  BILLING_OFFICER: [...STAFF_BASE, 'invoice:create', 'invoice:read', 'payment:record'],
  PATIENT: [
    'patient:read_self',
    'patient:update_self',
    'medical_record:read_self',
    'appointment:read_self',
    'appointment:request_self',
    'lab_result:read_self',
    'prescription:read_self',
    'invoice:read_self',
    'notification:read_self',
    'document:read_self',
    'consent:manage_self',
    'qr:display_self',
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasAllPermissions(role: Role, permissions: readonly Permission[]): boolean {
  return permissions.every((permission) => hasPermission(role, permission));
}
