import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Reception' };

export default function ReceptionPortalPage() {
  return <PortalPlaceholder portal="reception" />;
}
