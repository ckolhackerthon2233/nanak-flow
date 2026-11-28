import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Patient' };

export default function PatientPortalPage() {
  return <PortalPlaceholder portal="patient" />;
}
