'use client';

import { QR_PAYLOAD_PREFIX } from '@nanak-flow/shared';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/**
 * Renders a patient QR code from an opaque, server-issued token.
 * The QR encodes `nanakflow:p:<token>` only: never names, IDs, diagnoses or any
 * other PHI. Scanning staff resolve the token through the API, which checks RBAC
 * and writes an audit log entry.
 */
export function PatientQrCode({ token, size = 200 }: { token: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(`${QR_PAYLOAD_PREFIX}${token}`, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => !cancelled && setDataUrl(url))
      .catch(() => !cancelled && setDataUrl(null));
    return () => {
      cancelled = true;
    };
  }, [token, size]);

  if (!dataUrl)
    return (
      <div style={{ width: size, height: size }} className="animate-pulse rounded-md bg-muted" />
    );
  // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing for next/image to optimize
  return (
    <img src={dataUrl} width={size} height={size} alt="Patient QR code" className="rounded-md" />
  );
}
