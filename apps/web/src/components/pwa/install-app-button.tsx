'use client';

import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { promptInstall, useCanInstall } from './install-prompt';

/** "Install app" button, shown only while the browser offers to install Nanak Flow. */
export function InstallAppButton({ className }: { className?: string }) {
  const canInstall = useCanInstall();
  if (!canInstall) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      className={cn(className)}
      onClick={() => void promptInstall().catch(() => undefined)}
    >
      <Download aria-hidden />
      <span className="hidden sm:inline">Install app</span>
      <span className="sr-only sm:hidden">Install app</span>
    </Button>
  );
}
