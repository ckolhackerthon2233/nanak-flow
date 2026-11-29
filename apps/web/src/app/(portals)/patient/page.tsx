import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DashboardFallback } from '@/components/dashboard/dashboard-fallback';
import { PatientDashboard } from '@/features/patient/patient-dashboard';

export const metadata: Metadata = { title: 'Patient' };

/** Per-user, time-dependent dashboard: streamed on request, never prerendered. */
export default function PatientPortalPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <PatientDashboard />
    </Suspense>
  );
}
