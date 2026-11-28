'use client';

import { parseQrToken } from '@nanak-flow/shared';
import { useState } from 'react';
import { QrScanner } from '@/components/qr/qr-scanner';

type ScanResult = { ok: true; token: string } | { ok: false };

export function ScanPanel() {
  const [result, setResult] = useState<ScanResult | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <QrScanner
        onScan={(payload) => {
          const token = parseQrToken(payload);
          // TODO(api): resolve the token via the API (RBAC + audit log), then route to the patient record.
          setResult(token ? { ok: true, token } : { ok: false });
        }}
      />
      <div aria-live="polite" className="text-sm">
        {result?.ok === true && <p>Patient QR read. Patient lookup is not connected yet.</p>}
        {result?.ok === false && (
          <p className="text-destructive">This is not a Nanak Flow patient QR code.</p>
        )}
      </div>
    </div>
  );
}
