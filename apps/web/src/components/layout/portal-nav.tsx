'use client';

import { canAccessPortal } from '@nanak-flow/shared';
import { ScanLine } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { menuFor, portalFromPath } from '@/config/portal-menus';
import { PORTALS } from '@/config/portals';
import { useMe } from '@/features/session/use-me';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';

/**
 * Sidebar navigation. Each portal has its own menu; roles that can open several
 * portals also get a switcher. This only shapes the UI: the API enforces RBAC on
 * every request.
 */
export function PortalNav() {
  const pathname = usePathname();
  const { data: me, isPending } = useMe();
  const close = useUiStore((s) => s.setMobileNavOpen);
  // Hash links don't change the pathname, so remember which item was picked on this page.
  const [picked, setPicked] = useState<{ path: string; href: string } | null>(null);

  const portals = me ? PORTALS.filter((p) => canAccessPortal(me.role, p.id)) : isPending ? [] : PORTALS;
  const permissions = me?.permissions ?? [];
  const canScan = permissions.includes('patient_qr:scan');

  const pathPortal = portalFromPath(pathname);
  const current = portals.find((p) => p.id === pathPortal) ?? portals[0];
  const sections = current ? menuFor(current.id, permissions) : [];
  const menuHasScan = sections.some((s) => s.items.some((i) => i.href === '/scan'));

  const pickedHref = picked?.path === pathname ? picked.href : null;
  const isActive = (href: string) => {
    if (href.includes('#')) {
      if (!href.startsWith(`${pathname}#`)) return false;
      // Before anything is picked, the portal's first section reads as current.
      return pickedHref ? pickedHref === href : sections[0]?.items[0]?.href === href;
    }
    return pickedHref ? pickedHref === href : pathname === href;
  };
  const navigate = (href: string) => {
    setPicked({ path: href.split('#')[0] ?? href, href });
    close(false);
  };

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6">
      {isPending && (
        <div className="flex flex-col gap-1">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="mx-1 h-10 animate-pulse rounded-xl bg-muted" aria-hidden />
          ))}
        </div>
      )}

      {sections.map((section) => (
        <div key={section.label} className="flex flex-col gap-1">
          <SectionLabel>{section.label}</SectionLabel>
          {section.items.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={isActive(item.href)}
              onNavigate={() => navigate(item.href)}
            />
          ))}
        </div>
      ))}

      {canScan && !menuHasScan && (
        <div className="flex flex-col gap-1">
          <SectionLabel>Tools</SectionLabel>
          <NavLink
            href="/scan"
            label="Scan patient QR"
            icon={ScanLine}
            active={pathname === '/scan'}
            onNavigate={() => navigate('/scan')}
          />
        </div>
      )}

      {portals.length > 1 && (
        <div className="flex flex-col gap-1">
          <SectionLabel>Switch portal</SectionLabel>
          {portals.map(({ id, href, label, icon }) => (
            <NavLink
              key={id}
              href={href}
              label={label}
              icon={icon}
              active={id === pathPortal}
              onNavigate={() => navigate(href)}
            />
          ))}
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
      <Icon className="size-4.5" aria-hidden />
      {label}
    </Link>
  );
}
