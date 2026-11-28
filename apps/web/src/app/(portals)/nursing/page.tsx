import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Nursing' };

export default function NursingPortalPage() {
  return <PortalPlaceholder portal="nursing" />;
}
