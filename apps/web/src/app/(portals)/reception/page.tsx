import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DashboardFallback } from '@/components/dashboard/dashboard-fallback';
import { ReceptionDashboard } from '@/features/reception/reception-dashboard';

export const metadata: Metadata = { title: 'Reception' };

/** Per-user, time-dependent dashboard: streamed on request, never prerendered. */
export default function ReceptionPortalPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <ReceptionDashboard />
    </Suspense>
  );
}
