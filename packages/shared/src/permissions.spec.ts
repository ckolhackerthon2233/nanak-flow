import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLE_PERMISSIONS, hasPermission } from './permissions.js';
import { ROLES, canAccessPortal } from './roles.js';
import { parseQrToken } from './schemas.js';

describe('role permissions', () => {
  it('gives every role only known permissions', () => {
    for (const role of ROLES) {
      for (const permission of ROLE_PERMISSIONS[role]) {
        expect(PERMISSIONS).toContain(permission);
      }
    }
  });

  it('only lets patients read their own record', () => {
    expect(hasPermission('PATIENT', 'patient:read')).toBe(false);
    expect(hasPermission('PATIENT', 'patient:read_self')).toBe(true);
  });

  it('keeps clinical data away from non-clinical staff', () => {
    expect(hasPermission('RECEPTIONIST', 'medical_record:read')).toBe(false);
    expect(hasPermission('BILLING_OFFICER', 'lab_result:read')).toBe(false);
  });

  it('grants each portal the permissions its workflows need', () => {
    expect(hasPermission('RECEPTIONIST', 'invitation:send')).toBe(true);
    expect(hasPermission('LAB_TECHNICIAN', 'lab_result:verify')).toBe(true);
    expect(hasPermission('PHARMACIST', 'inventory:manage')).toBe(true);
    expect(hasPermission('NURSE', 'nursing_note:write')).toBe(true);
    expect(hasPermission('PATIENT', 'qr:display_self')).toBe(true);
    expect(hasPermission('HOSPITAL_ADMIN', 'department:manage')).toBe(true);
  });

  it('keeps operational permissions within their department', () => {
    expect(hasPermission('PATIENT', 'inventory:manage')).toBe(false);
    expect(hasPermission('PATIENT', 'lab_result:verify')).toBe(false);
    expect(hasPermission('NURSE', 'inventory:manage')).toBe(false);
    expect(hasPermission('DOCTOR', 'lab_result:verify')).toBe(false);
    expect(hasPermission('BILLING_OFFICER', 'invitation:send')).toBe(false);
    expect(hasPermission('RECEPTIONIST', 'patient_qr:scan')).toBe(true);
    expect(hasPermission('HOSPITAL_ADMIN', 'medical_record:read')).toBe(false);
  });

  it('restricts portals by role', () => {
    expect(canAccessPortal('DOCTOR', 'doctor')).toBe(true);
    expect(canAccessPortal('PATIENT', 'admin')).toBe(false);
  });
});

describe('parseQrToken', () => {
  it('extracts the token from a valid payload', () => {
    expect(parseQrToken('nanakflow:p:abcdefghijklmnopqrstuvwxyz')).toBe(
      'abcdefghijklmnopqrstuvwxyz',
    );
  });

  it('rejects payloads that are not Nanak Flow tokens', () => {
    expect(parseQrToken('John Doe, DOB 1990-01-01')).toBeNull();
    expect(parseQrToken('nanakflow:p:short')).toBeNull();
  });
});
