import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Doctor' };

export default function DoctorPortalPage() {
  return <PortalPlaceholder portal="doctor" />;
}
