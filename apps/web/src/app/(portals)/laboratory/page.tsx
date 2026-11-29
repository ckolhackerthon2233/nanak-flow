import type { Metadata } from 'next';
import { LabBoard } from '@/features/laboratory/lab-board';

export const metadata: Metadata = { title: 'Laboratory' };

export default function LaboratoryPortalPage() {
  return <LabBoard />;
}
