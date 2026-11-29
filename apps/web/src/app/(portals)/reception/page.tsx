import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DashboardFallback } from '@/components/dashboard/dashboard-fallback';
import { RegistrationBoard } from '@/features/reception/registration-board';

export const metadata: Metadata = { title: 'Reception' };

/** Per-user, time-dependent dashboard: streamed on request, never prerendered. */
export default function ReceptionPortalPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <RegistrationBoard />
    </Suspense>
  );
}
