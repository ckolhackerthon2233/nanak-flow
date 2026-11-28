import type { Role } from '@nanak-flow/shared';

/**
 * Fictional accounts created by `pnpm db:seed` (see apps/api/prisma/seed.ts).
 * Shown on the login page only for local development, and only when
 * NEXT_PUBLIC_DEMO_PASSWORD is set in apps/web/.env.local.
 */
export interface DemoAccount {
  email: string;
  label: string;
  role: Role;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { email: 'superadmin@demo.nanakflow.test', label: 'Super admin', role: 'SUPER_ADMIN' },
  { email: 'admin@demo.nanakflow.test', label: 'Hospital admin', role: 'HOSPITAL_ADMIN' },
  { email: 'reception@demo.nanakflow.test', label: 'Receptionist', role: 'RECEPTIONIST' },
  { email: 'doctor@demo.nanakflow.test', label: 'Doctor', role: 'DOCTOR' },
  { email: 'nurse@demo.nanakflow.test', label: 'Nurse', role: 'NURSE' },
  { email: 'lab@demo.nanakflow.test', label: 'Lab technician', role: 'LAB_TECHNICIAN' },
  { email: 'pharmacist@demo.nanakflow.test', label: 'Pharmacist', role: 'PHARMACIST' },
  { email: 'billing@demo.nanakflow.test', label: 'Billing officer', role: 'BILLING_OFFICER' },
  { email: 'patient@demo.nanakflow.test', label: 'Patient', role: 'PATIENT' },
];

/** The demo password, or null when the demo panel must stay hidden. */
export function demoPassword(
  nodeEnv: string | undefined = process.env.NODE_ENV,
  value: string | undefined = process.env.NEXT_PUBLIC_DEMO_PASSWORD,
): string | null {
  if (nodeEnv === 'production') return null;
  return value?.trim() || null;
}
