import type { Metadata } from 'next';
import { PortalPlaceholder } from '@/components/layout/portal-placeholder';

export const metadata: Metadata = { title: 'Admin' };

export default function AdminPortalPage() {
  return <PortalPlaceholder portal="admin" />;
}
