import type { Metadata } from 'next';
import { AdminBoard } from '@/features/admin/admin-board';

export const metadata: Metadata = { title: 'Admin' };

export default function AdminPortalPage() {
  return <AdminBoard />;
}
