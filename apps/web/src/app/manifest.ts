import type { MetadataRoute } from 'next';

/**
 * Web app manifest: lets Chrome (desktop and Android) and other browsers install
 * Nanak Flow as a standalone app. Served at /manifest.webmanifest.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Nanak Flow',
    short_name: 'Nanak Flow',
    description: 'Hospital patient records and access management',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f4f6fb',
    theme_color: '#f4f6fb',
    categories: ['medical', 'health', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'Scan patient QR', short_name: 'Scan QR', url: '/scan' }],
  };
}
