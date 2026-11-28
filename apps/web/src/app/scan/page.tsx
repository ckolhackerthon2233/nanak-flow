import type { Metadata } from 'next';
import { ScanPanel } from './scan-panel';

export const metadata: Metadata = { title: 'Scan patient QR' };

export default function ScanPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Scan patient QR</h1>
      <p className="text-sm text-muted-foreground">
        Patient QR codes hold an opaque token only. Patient details are fetched from the API after
        your role is checked, and every lookup is audited.
      </p>
      <ScanPanel />
    </main>
  );
}
