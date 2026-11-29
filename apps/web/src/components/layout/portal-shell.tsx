'use client';

import { Activity, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import { PortalNav } from './portal-nav';
import { Topbar } from './topbar';
import { UserCard } from './user-card';

export function PortalShell({ children }: { children: ReactNode }) {
  const open = useUiStore((s) => s.mobileNavOpen);
  const setOpen = useUiStore((s) => s.setMobileNavOpen);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  return (
    <div className="flex min-h-full flex-1 bg-background">
      {open && (
        <div
          className="fixed inset-0 z-30 bg-foreground/20 md:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col gap-6 bg-sidebar p-4 shadow-sm ring-1 ring-foreground/5 transition-transform md:sticky md:top-0 md:h-dvh md:translate-x-0',
          open ? 'translate-x-0' : 'invisible -translate-x-full md:visible',
        )}
      >
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl px-2 py-1 font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-info text-primary-foreground">
              <Activity className="size-5" aria-hidden />
            </span>
            <span className="leading-tight">
              Nanak Flow
              <span className="block text-[11px] font-normal text-muted-foreground">
                Hospital records
              </span>
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <X aria-hidden />
          </Button>
        </div>
        <PortalNav />
        <UserCard />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="flex-1 px-4 pb-10 md:px-8">{children}</main>
      </div>
    </div>
  );
}
