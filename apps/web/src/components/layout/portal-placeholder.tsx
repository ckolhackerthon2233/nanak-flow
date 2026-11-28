'use client';

import type { Portal } from '@nanak-flow/shared';
import { motion } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getPortal } from '@/config/portals';

/** Placeholder for portals that haven't been built yet. */
export function PortalPlaceholder({ portal }: { portal: Portal }) {
  const { label, description, icon: Icon, roles } = getPortal(portal);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Icon className="size-5 text-primary" aria-hidden />
            {label} portal
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>Not built yet. See docs/ for the planned features and API contracts.</p>
          <div className="flex flex-wrap items-center gap-2">
            <span>Allowed roles:</span>
            {roles.map((role) => (
              <Badge key={role} variant="secondary">
                {role}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
