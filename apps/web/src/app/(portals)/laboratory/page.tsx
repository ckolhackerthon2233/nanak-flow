import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Laboratory' };

export default function LaboratoryPortalPage() {
  return <PortalPlaceholder portal="laboratory" />;
}
