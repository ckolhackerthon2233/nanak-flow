import { WifiOff } from 'lucide-react';
import type { Metadata } from 'next';
import { RetryButton } from './retry-button';

export const metadata: Metadata = { title: 'Offline' };

/**
 * Shown by the service worker when a page can't be reached. It is static and holds
 * no patient data: records are never stored on the device.
 */
export default function OfflinePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-muted">
        <WifiOff className="size-7 text-muted-foreground" aria-hidden />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">You’re offline</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Nanak Flow needs a connection to load records. Patient data is never kept on this device, so
        reconnect and try again.
      </p>
      <RetryButton />
    </main>
  );
}
