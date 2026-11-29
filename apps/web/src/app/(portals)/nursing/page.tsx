import type { Metadata } from 'next';
import { NursingBoard } from '@/features/nursing/nursing-board';

export const metadata: Metadata = { title: 'Nursing' };

export default function NursingPortalPage() {
  return <NursingBoard />;
}
