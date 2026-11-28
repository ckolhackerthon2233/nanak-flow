'use client';

import { useEffect, useId, useRef, useState } from 'react';

type QrScannerProps = {
  /** Called once per distinct decoded payload. */
  onScan: (payload: string) => void;
};

/** Camera QR scanner (html5-qrcode). Loaded client-side only; needs HTTPS or localhost. */
export function QrScanner({ onScan }: QrScannerProps) {
  const elementId = `qr-scanner-${useId().replace(/:/g, '')}`;
  const onScanRef = useRef(onScan);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let stopped = false;
    let lastPayload: string | null = null;
    let scanner: import('html5-qrcode').Html5Qrcode | null = null;

    void import('html5-qrcode').then(async ({ Html5Qrcode }) => {
      if (stopped) return;
      scanner = new Html5Qrcode(elementId, { verbose: false });
      try {
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            if (decoded === lastPayload) return;
            lastPayload = decoded;
            onScanRef.current(decoded);
          },
          undefined,
        );
      } catch {
        setError('Camera unavailable. Allow camera access and use HTTPS or localhost.');
      }
    });

    return () => {
      stopped = true;
      if (scanner?.isScanning) void scanner.stop().then(() => scanner?.clear());
    };
  }, [elementId]);

  return (
    <div className="flex flex-col gap-2">
      <div
        id={elementId}
        className="aspect-square w-full max-w-sm overflow-hidden rounded-lg border bg-muted"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
