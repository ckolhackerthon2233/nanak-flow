import { ROLES } from '@nanak-flow/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authUrl, portalForRole, signOut } from './auth';

describe('signOut', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not throw when the API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(signOut()).resolves.toBeUndefined();
  });
});

describe('authUrl', () => {
  it('targets the Better Auth path on the API origin, not under /api/v1', () => {
    expect(authUrl('/sign-in/email', 'http://localhost:4000/api/v1')).toBe(
      'http://localhost:4000/api/auth/sign-in/email',
    );
  });
});

describe('portalForRole', () => {
  it('sends each role to its portal', () => {
    expect(portalForRole('SUPER_ADMIN')).toBe('admin');
    expect(portalForRole('HOSPITAL_ADMIN')).toBe('admin');
    expect(portalForRole('RECEPTIONIST')).toBe('reception');
    expect(portalForRole('DOCTOR')).toBe('doctor');
    expect(portalForRole('NURSE')).toBe('nursing');
    expect(portalForRole('LAB_TECHNICIAN')).toBe('laboratory');
    expect(portalForRole('PHARMACIST')).toBe('pharmacy');
    expect(portalForRole('BILLING_OFFICER')).toBe('billing');
    expect(portalForRole('PATIENT')).toBe('patient');
  });

  it('gives every role somewhere to land', () => {
    for (const role of ROLES) expect(portalForRole(role)).not.toBeNull();
  });
});
