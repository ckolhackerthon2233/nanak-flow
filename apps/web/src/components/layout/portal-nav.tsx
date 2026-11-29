'use client';

import { canAccessPortal } from '@nanak-flow/shared';
import { ScanLine } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { PORTALS } from '@/config/portals';
import { useMe } from '@/features/session/use-me';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';

/**
 * Sidebar navigation. Shows only the portals the signed-in role can open.
 * This only shapes the UI: the API enforces RBAC on every request.
 */
export function PortalNav() {
  const pathname = usePathname();
  const { data: me, isPending } = useMe();
  const close = useUiStore((s) => s.setMobileNavOpen);

  const portals = me ? PORTALS.filter((p) => canAccessPortal(me.role, p.id)) : [];
  const canScan = me?.permissions.includes('patient_qr:scan') ?? false;

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <SectionLabel>Main menu</SectionLabel>
        {isPending &&
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="mx-1 h-10 animate-pulse rounded-xl bg-muted" aria-hidden />
          ))}
        {portals.map(({ id, href, label, icon }) => (
          <NavLink
            key={id}
            href={href}
            label={label}
            icon={icon}
            active={pathname === href || pathname.startsWith(`${href}/`)}
            onNavigate={() => close(false)}
          />
        ))}
      </div>
      {canScan && (
        <div className="flex flex-col gap-1">
          <SectionLabel>System</SectionLabel>
          <NavLink
            href="/scan"
            label="Scan patient QR"
            icon={ScanLine}
            active={pathname === '/scan'}
            onNavigate={() => close(false)}
          />
        </div>
      )}
    </nav>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
      {children}
    </p>
  );
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        active && 'bg-sidebar-accent text-info hover:bg-sidebar-accent hover:text-info',
      )}
    >
      <Icon className="size-[18px]" aria-hidden />
      {label}
    </Link>
  );
}
