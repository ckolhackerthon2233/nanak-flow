import Link from 'next/link';
import type { ReactNode } from 'react';
import { Activity, ScanLine } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { PortalNav } from './portal-nav';
import { SignOutButton } from './sign-out-button';

export function PortalShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1">
      <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r bg-card p-4 md:flex">
        <Link href="/" className="flex items-center gap-2 px-3 font-semibold">
          <Activity className="size-5 text-primary" aria-hidden />
          Nanak Flow
        </Link>
        <PortalNav />
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-end gap-2 border-b px-4">
          <Link href="/scan" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <ScanLine aria-hidden />
            Scan patient QR
          </Link>
          <SignOutButton />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
