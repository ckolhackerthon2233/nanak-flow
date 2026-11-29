'use client';

import { PORTAL_ROLES, type Portal } from '@nanak-flow/shared';
import { Menu, ScanLine } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button, buttonVariants } from '@/components/ui/button';
import { getPortal } from '@/config/portals';
import { initials } from '@/features/session/role-labels';
import { useMe } from '@/features/session/use-me';
import { useUiStore } from '@/stores/ui-store';
import { LiveClock } from './live-clock';

function portalFromPath(pathname: string): Portal | null {
  const segment = pathname.split('/')[1] ?? '';
  return segment in PORTAL_ROLES ? (segment as Portal) : null;
}

export function Topbar() {
  const pathname = usePathname();
  const { data: me } = useMe();
  const toggleNav = useUiStore((s) => s.toggleMobileNav);
  const portalId = portalFromPath(pathname);
  const portal = portalId ? getPortal(portalId) : null;
  const canScan = me?.permissions.includes('patient_qr:scan') ?? false;

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 bg-background/80 px-4 backdrop-blur md:px-8">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={toggleNav}
        aria-label="Open navigation"
      >
        <Menu aria-hidden />
      </Button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {portal ? `${portal.label} portal` : 'Nanak Flow'}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {me?.hospital?.name ?? portal?.description ?? ''}
        </p>
      </div>
      <div className="hidden sm:block">
        <LiveClock />
      </div>
      {canScan && (
        <Link href="/scan" className={buttonVariants({ size: 'sm' })}>
          <ScanLine aria-hidden />
          <span className="hidden sm:inline">Scan QR</span>
          <span className="sr-only sm:hidden">Scan patient QR</span>
        </Link>
      )}
      {me && (
        <span
          className="hidden size-9 items-center justify-center rounded-full bg-info-soft text-xs font-semibold text-info sm:flex"
          title={me.user.name}
          aria-hidden
        >
          {initials(me.user.name)}
        </span>
      )}
    </header>
  );
}
