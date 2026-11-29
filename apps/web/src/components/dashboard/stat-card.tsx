import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TONE_CLASSES, type Tone } from './tone';

/** KPI tile: label, big figure, caption and a tinted icon square. Figures must come from real data. */
export function StatCard({
  label,
  value,
  caption,
  icon: Icon,
  tone = 'info',
  progress,
  emphasis = false,
}: {
  label: string;
  value: string | number;
  caption?: string;
  icon: LucideIcon;
  tone?: Tone;
  /** 0 to 1; renders a thin progress bar. */
  progress?: number;
  /** Tints the whole card (used for critical figures). */
  emphasis?: boolean;
}) {
  const t = TONE_CLASSES[tone];
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-2xl p-5 shadow-sm ring-1 ring-foreground/5',
        emphasis ? t.soft : 'bg-card',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn('text-sm font-medium', emphasis ? t.text : 'text-muted-foreground')}>
            {label}
          </p>
          <p className={cn('mt-2 text-3xl font-semibold tabular-nums', emphasis && t.text)}>
            {value}
          </p>
        </div>
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl',
            emphasis ? 'bg-card' : t.soft,
            t.text,
          )}
        >
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
      {progress !== undefined && (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={`${label} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div
            className={cn('h-full rounded-full', t.dot)}
            style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
          />
        </div>
      )}
      {caption && (
        <p className={cn('text-xs', emphasis ? t.text : 'text-muted-foreground')}>{caption}</p>
      )}
    </div>
  );
}
