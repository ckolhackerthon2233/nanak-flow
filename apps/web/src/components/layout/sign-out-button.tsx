'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { signOut } from '@/lib/auth';
import { cn } from '@/lib/utils';

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);
    try {
      await signOut();
    } finally {
      router.replace('/login');
    }
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(className)}
      onClick={handleClick}
      disabled={pending}
    >
      <LogOut aria-hidden />
      Sign out
    </Button>
  );
}
