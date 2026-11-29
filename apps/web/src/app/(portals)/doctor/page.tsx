import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DashboardFallback } from '@/components/dashboard/dashboard-fallback';
import { DoctorClinicBoard } from '@/features/doctor/clinic-board';

export const metadata: Metadata = { title: 'Doctor' };

/** Per-user, time-dependent dashboard: streamed on request, never prerendered. */
export default function DoctorPortalPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DoctorClinicBoard />
    </Suspense>
  );
}
