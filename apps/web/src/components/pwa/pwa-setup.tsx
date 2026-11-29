'use client';

import { useEffect } from 'react';
import { listenForInstallPrompt } from './install-prompt';

/**
 * Registers the service worker (production only, so dev builds never serve stale
 * assets) and captures the browser's install offer.
 */
export function PwaSetup() {
  useEffect(() => {
    const stop = listenForInstallPrompt();
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }
    return stop;
  }, []);
  return null;
}
