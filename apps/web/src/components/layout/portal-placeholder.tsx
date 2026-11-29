'use client';

import type { Portal } from '@nanak-flow/shared';
import { motion } from 'framer-motion';
import { Construction } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/page-header';
import { getPortal } from '@/config/portals';

/** Shown for portals whose API module isn't built yet. No figures: nothing here is real data. */
export function PortalPlaceholder({ portal }: { portal: Portal }) {
  const { label, description, icon: Icon, roles } = getPortal(portal);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={`${label} portal`} description={description} />
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex flex-col items-center gap-4 rounded-2xl bg-card px-6 py-14 text-center shadow-sm ring-1 ring-foreground/5"
      >
        <div className="relative">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-info-soft text-info">
            <Icon className="size-7" aria-hidden />
          </div>
          <span className="absolute -right-2 -bottom-2 flex size-7 items-center justify-center rounded-full bg-warning-soft text-warning ring-4 ring-card">
            <Construction className="size-3.5" aria-hidden />
          </span>
        </div>
        <div className="max-w-md">
          <h2 className="text-lg font-semibold">This module is being built</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The {label.toLowerCase()} workflows and their API are next on the roadmap. Your access is
            already set up, so they will appear here as soon as they ship.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5">
          {roles.map((role) => (
            <span key={role} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
              {role}
            </span>
          ))}
        </div>
      </motion.section>
    </div>
  );
}
