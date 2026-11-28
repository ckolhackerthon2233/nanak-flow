import Link from 'next/link';
import { Activity } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PORTALS } from '@/config/portals';

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xl font-semibold">
          <Activity className="size-6 text-primary" aria-hidden />
          Nanak Flow
        </div>
        <Link href="/login" className={buttonVariants()}>
          Sign in
        </Link>
      </header>
      <section className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Hospital portals</h1>
        <p className="text-muted-foreground">
          Each portal is restricted to the roles shown. The API enforces access; the UI only hides
          what a role cannot use.
        </p>
      </section>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PORTALS.map(({ id, label, description, href, icon: Icon }) => (
          <li key={id}>
            <Link
              href={href}
              className="block h-full rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Card className="h-full transition-colors hover:bg-accent">
                <CardHeader>
                  <Icon className="size-5 text-primary" aria-hidden />
                  <CardTitle>{label}</CardTitle>
                  <CardDescription>{description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
