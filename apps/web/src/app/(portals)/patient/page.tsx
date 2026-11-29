import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DashboardFallback } from '@/components/dashboard/dashboard-fallback';
import { CareBoard } from '@/features/patient/care-board';
import { MyDetailsSection } from '@/features/patient/my-details-card';

export const metadata: Metadata = { title: 'Patient' };

/** Per-user, time-dependent dashboard: streamed on request, never prerendered. */
export default function PatientPortalPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <div className="flex flex-col gap-6">
        <MyDetailsSection />
        <CareBoard />
      </div>
    </Suspense>
  );
}
