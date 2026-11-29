'use client';

import { parseQrToken } from '@nanak-flow/shared';
import { QrCode, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { QueryError } from '@/components/dashboard/query-state';
import { SectionCard } from '@/components/dashboard/section-card';
import { PatientQrCode } from '@/components/qr/patient-qr-code';
import { useMyQr } from './api';

/** Rotating check-in code. The QR holds only an opaque, single-use token. */
export function PatientQrCard() {
  const qr = useMyQr();
  const remaining = useSecondsUntil(qr.data?.expiresAt);
  const token = qr.data ? parseQrToken(qr.data.payload) : null;
  const ttl = qr.data?.ttlSeconds ?? 30;

  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          <QrCode className="size-4 text-info" aria-hidden />
          Check-in code
        </span>
      }
      description="Show this to your doctor or pharmacist to scan."
      bodyClassName="flex flex-col items-center gap-4"
    >
      {qr.isError ? (
        <QueryError error={qr.error} onRetry={() => void qr.refetch()} />
      ) : !token ? (
        <div className="size-[200px] animate-pulse rounded-xl bg-muted" />
      ) : (
        <>
          <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-foreground/5">
            <PatientQrCode token={token} size={200} />
          </div>
          <div className="flex w-full max-w-[220px] flex-col gap-1.5" aria-live="polite">
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-info transition-[width] duration-1000 ease-linear"
                style={{ width: `${Math.min(100, (remaining / ttl) * 100)}%` }}
              />
            </div>
            <p className="text-center text-xs text-muted-foreground tabular-nums">
              {remaining > 0 ? `Refreshes in ${remaining}s` : 'Refreshing…'}
            </p>
          </div>
        </>
      )}
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
        The code contains no personal details and works once, for a few seconds.
      </p>
    </SectionCard>
  );
}

function useSecondsUntil(iso: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(id);
  }, []);
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1_000));
}
