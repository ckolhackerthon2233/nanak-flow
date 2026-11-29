'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useClinic } from './store';
import type { Surface } from './model';

const tones = {
  neutral: 'bg-muted text-muted-foreground',
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
} as const;

export function Pill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: keyof typeof tones;
}) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', tones[tone])}>
      {children}
    </span>
  );
}

export function Panel({
  id,
  title,
  description,
  action,
  children,
  className,
}: {
  /** Anchor the portal sidebar menu links to (`/doctor#appointments`). */
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn('scroll-mt-20 rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/5 md:p-5', className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = 'info',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: keyof typeof tones;
}) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-sm ring-1 ring-foreground/5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && (
        <p className="mt-2">
          <Pill tone={tone}>{hint}</Pill>
        </p>
      )}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

export const selectClass =
  'h-10 rounded-lg border border-input bg-transparent px-2.5 text-base md:h-8 md:text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

export function Activity({ surface }: { surface: Surface }) {
  const feed = useClinic((state) => state.clinic.feed);
  const items = feed.filter((item) => item.surfaces.includes(surface)).slice(0, 5);
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing new on this desk yet.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.id} className="border-l-2 border-info/40 pl-3">
          <p className="text-sm">{item.text}</p>
          <p className="text-xs text-muted-foreground">{item.at}</p>
        </li>
      ))}
    </ul>
  );
}

export function DemoNote() {
  return (
    <p className="rounded-xl bg-info-soft px-3 py-2 text-sm text-info">
      This desk shares one clinic record with the other portals. Register, order, dispense, or take a payment here and it shows up on the desks that need it.
    </p>
  );
}
