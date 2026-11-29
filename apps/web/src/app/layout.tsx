import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { PwaSetup } from '@/components/pwa/pwa-setup';
import { Providers } from './providers';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: { default: 'Nanak Flow', template: '%s | Nanak Flow' },
  description: 'Hospital patient records and access management',
  robots: { index: false, follow: false },
  applicationName: 'Nanak Flow',
  // Installed on iOS via "Add to Home Screen"; Chrome uses app/manifest.ts.
  appleWebApp: { capable: true, title: 'Nanak Flow', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f6fb' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <PwaSetup />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
