import { PORTAL_ROLES, type Portal } from '@nanak-flow/shared';
import {
  Banknote,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  type LucideIcon,
  Pill,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react';

export type PortalConfig = {
  id: Portal;
  label: string;
  description: string;
  href: `/${Portal}`;
  icon: LucideIcon;
  roles: (typeof PORTAL_ROLES)[Portal];
};

const meta: Record<Portal, Omit<PortalConfig, 'id' | 'href' | 'roles'>> = {
  admin: {
    label: 'Administration',
    description: 'Hospitals, staff, roles and audit logs.',
    icon: ShieldCheck,
  },
  reception: {
    label: 'Reception',
    description: 'Registration, appointments and queues.',
    icon: ClipboardList,
  },
  doctor: {
    label: 'Doctor',
    description: 'Consultations, diagnoses and orders.',
    icon: Stethoscope,
  },
  nursing: {
    label: 'Nursing',
    description: 'Vitals, ward rounds and care notes.',
    icon: HeartPulse,
  },
  laboratory: {
    label: 'Laboratory',
    description: 'Test orders, samples and results.',
    icon: FlaskConical,
  },
  pharmacy: { label: 'Pharmacy', description: 'Prescriptions and dispensing.', icon: Pill },
  billing: { label: 'Billing', description: 'Invoices, payments and insurance.', icon: Banknote },
  patient: {
    label: 'Patient',
    description: 'Your appointments, records and QR card.',
    icon: UserRound,
  },
};

export const PORTALS: PortalConfig[] = (Object.keys(PORTAL_ROLES) as Portal[]).map((id) => ({
  id,
  href: `/${id}`,
  roles: PORTAL_ROLES[id],
  ...meta[id],
}));

export function getPortal(id: Portal): PortalConfig {
  return PORTALS.find((portal) => portal.id === id)!;
}
