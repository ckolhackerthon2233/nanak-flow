'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PORTALS } from '@/config/portals';
import { cn } from '@/lib/utils';

/**
 * Lists every portal while auth is not wired up yet.
 * TODO(auth): show only the portals the signed-in user's role can access
 * (canAccessPortal from @nanak-flow/shared). The API still enforces RBAC.
 */
export function PortalNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Portals" className="flex flex-col gap-1">
      {PORTALS.map(({ id, href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={id}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
              active && 'bg-accent font-medium text-accent-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
