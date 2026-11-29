import { PORTAL_ROLES, type Portal } from '@nanak-flow/shared';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  Building2,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  HeartPulse,
  History,
  LayoutDashboard,
  ListOrdered,
  type LucideIcon,
  MessageSquare,
  Package,
  Pill,
  QrCode,
  Receipt,
  ScanLine,
  ScrollText,
  Stethoscope,
  UserPlus,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';

export type PortalMenuItem = {
  label: string;
  /** A route, or a section on the portal page (`/doctor#appointments`). */
  href: string;
  icon: LucideIcon;
  /** Only shown when the signed-in role holds this permission. The API still enforces it. */
  permission?: string;
};

export type PortalMenuSection = { label: string; items: PortalMenuItem[] };

const scanItem: PortalMenuItem = {
  label: 'Scan patient QR',
  href: '/scan',
  icon: ScanLine,
  permission: 'patient_qr:scan',
};

/**
 * Each portal's own sidebar menu. Section links point at the `Panel` ids on that
 * portal's page, so every item lands on real content.
 */
export const PORTAL_MENUS: Record<Portal, PortalMenuSection[]> = {
  admin: [
    {
      label: 'Administration',
      items: [
        { label: 'Overview', href: '/admin', icon: LayoutDashboard },
        { label: 'Staff on duty', href: '/admin#staff', icon: Users },
        { label: 'Needs attention', href: '/admin#attention', icon: AlertTriangle },
        { label: 'Audit activity', href: '/admin#activity', icon: ScrollText },
      ],
    },
  ],
  reception: [
    {
      label: 'Front desk',
      items: [
        { label: 'Register patient', href: '/reception#register', icon: UserPlus },
        { label: 'Polyclinic', href: '/reception#polyclinic', icon: Building2 },
        { label: 'Today’s queue', href: '/reception#queue', icon: ListOrdered },
        { label: 'Desk updates', href: '/reception#desk-updates', icon: MessageSquare },
      ],
    },
  ],
  doctor: [
    {
      label: 'Clinic',
      items: [
        { label: 'Appointments', href: '/doctor#appointments', icon: CalendarDays },
        { label: 'Consultation', href: '/doctor#consultation', icon: Stethoscope },
        { label: 'Desk updates', href: '/doctor#updates', icon: MessageSquare },
      ],
    },
    { label: 'Patients', items: [scanItem] },
  ],
  nursing: [
    {
      label: 'Ward',
      items: [
        { label: 'Rooms', href: '/nursing#rooms', icon: BedDouble },
        { label: 'Critical alerts', href: '/nursing#alerts', icon: AlertTriangle },
        { label: 'Vitals', href: '/nursing#vitals', icon: HeartPulse },
        { label: 'Handover', href: '/nursing#handover', icon: ClipboardCheck },
      ],
    },
  ],
  laboratory: [
    {
      label: 'Laboratory',
      items: [
        { label: 'Orders', href: '/laboratory#orders', icon: FlaskConical },
        { label: 'Lab log', href: '/laboratory#lab-log', icon: History },
      ],
    },
  ],
  pharmacy: [
    {
      label: 'Dispensary',
      items: [
        { label: 'Prescriptions', href: '/pharmacy#prescriptions', icon: Pill },
        { label: 'Low stock', href: '/pharmacy#stock', icon: Package },
        { label: 'Dispensary log', href: '/pharmacy#dispensary-log', icon: History },
      ],
    },
    { label: 'Patients', items: [scanItem] },
  ],
  billing: [
    {
      label: 'Billing',
      items: [
        { label: 'Invoices', href: '/billing#invoices', icon: Receipt },
        { label: 'Cashier log', href: '/billing#cashier-log', icon: Wallet },
      ],
    },
  ],
  patient: [
    {
      label: 'My account',
      items: [
        { label: 'My details', href: '/patient#details', icon: UserRound },
        { label: 'My QR code', href: '/patient#qr', icon: QrCode },
      ],
    },
    {
      label: 'My care',
      items: [
        { label: 'Visits', href: '/patient#visits', icon: CalendarDays },
        { label: 'Medicines', href: '/patient#medicines', icon: Pill },
        { label: 'Results', href: '/patient#results', icon: FileText },
        { label: 'Bills', href: '/patient#bills', icon: Receipt },
        { label: 'Shared notes', href: '/patient#notes', icon: ClipboardList },
        { label: 'Activity', href: '/patient#activity', icon: Activity },
      ],
    },
  ],
};

/** The portal a pathname belongs to, or null outside the portals (`/scan`). */
export function portalFromPath(pathname: string): Portal | null {
  const segment = pathname.split('/')[1] ?? '';
  return Object.hasOwn(PORTAL_ROLES, segment) ? (segment as Portal) : null;
}

/** A portal's menu, without the items the role lacks the permission for. */
export function menuFor(portal: Portal, permissions: readonly string[]): PortalMenuSection[] {
  return PORTAL_MENUS[portal]
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.permission || permissions.includes(item.permission)),
    }))
    .filter((section) => section.items.length > 0);
}
