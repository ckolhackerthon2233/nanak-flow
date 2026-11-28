import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Billing' };

export default function BillingPortalPage() {
  return <PortalPlaceholder portal="billing" />;
}
