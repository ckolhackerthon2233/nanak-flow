import type { Metadata } from 'next';
import { PharmacyBoard } from '@/features/pharmacy/pharmacy-board';

export const metadata: Metadata = { title: 'Pharmacy' };

export default function PharmacyPortalPage() {
  return <PharmacyBoard />;
}
