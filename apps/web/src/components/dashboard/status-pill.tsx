import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { TONE_CLASSES, type Tone } from './tone';

/** Rounded status label with a coloured dot (Confirmed, Pending, Critical and so on). */
export function StatusPill({ tone, children }: { tone: Tone; children: ReactNode }) {
  const t = TONE_CLASSES[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        t.soft,
        t.text,
      )}
    >
      <span className={cn('size-1.5 rounded-full', t.dot)} aria-hidden />
      {children}
    </span>
  );
}
