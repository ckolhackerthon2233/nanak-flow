'use client';

import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { initials, ROLE_LABELS } from '@/features/session/role-labels';
import { useMe } from '@/features/session/use-me';
import { SignOutButton } from './sign-out-button';

/** Signed-in user summary at the bottom of the sidebar. */
export function UserCard() {
  const { data: me, isPending, isError } = useMe();

  if (isPending) return <div className="h-16 animate-pulse rounded-2xl bg-muted" aria-hidden />;

  if (isError || !me) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3 text-sm">
        <p className="text-muted-foreground">You are not signed in.</p>
        <Link href="/login" className={buttonVariants({ size: 'sm' })}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3">
      <div className="flex items-center gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-info text-sm font-semibold text-primary-foreground"
          aria-hidden
        >
          {initials(me.user.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{me.user.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {ROLE_LABELS[me.role]}
            {me.hospital ? ` · ${me.hospital.code}` : ''}
          </p>
        </div>
      </div>
      <SignOutButton className="w-full justify-start" />
    </div>
  );
}
