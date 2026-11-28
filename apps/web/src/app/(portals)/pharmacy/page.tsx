import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Pharmacy' };

export default function PharmacyPortalPage() {
  return <PortalPlaceholder portal="pharmacy" />;
}
