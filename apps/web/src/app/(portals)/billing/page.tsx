import type { Metadata } from 'next';
import { BillingBoard } from '@/features/billing/billing-board';

export const metadata: Metadata = { title: 'Billing' };

export default function BillingPortalPage() {
  return <BillingBoard />;
}
