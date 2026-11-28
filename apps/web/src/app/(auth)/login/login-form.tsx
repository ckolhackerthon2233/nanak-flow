'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { emailSchema, type Role } from '@nanak-flow/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api-client';
import { portalForRole, SignInError, signInWithEmail } from '@/lib/auth';
import { DEMO_ACCOUNTS, demoPassword } from '@/lib/demo-accounts';

const DEMO_PASSWORD = demoPassword();

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.input<typeof loginSchema>;

export function LoginForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null);
    try {
      await signInWithEmail(email, password);
      const me = await api.get<{ role: Role }>('/me');
      const portal = portalForRole(me.role);
      if (!portal) {
        setFormError('Your account has no portal access. Contact your hospital admin.');
        return;
      }
      router.replace(`/${portal}`);
    } catch (error) {
      setFormError(
        error instanceof SignInError ? error.message : 'Sign-in failed. Try again later.',
      );
    }
  });

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Use your hospital staff or patient account.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'email-error' : undefined}
              {...register('email')}
            />
            {errors.email && (
              <p id="email-error" className="text-sm text-destructive">
                {errors.email.message}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'password-error' : undefined}
              {...register('password')}
            />
            {errors.password && (
              <p id="password-error" className="text-sm text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
        </form>
        {DEMO_PASSWORD && (
          <section aria-labelledby="demo-accounts" className="mt-6 border-t pt-4">
            <h2 id="demo-accounts" className="text-sm font-medium">
              Demo accounts (local only)
            </h2>
            <p className="mb-3 text-xs text-muted-foreground">
              Click a role to sign in. Password: <code>{DEMO_PASSWORD}</code>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((account) => (
                <Button
                  key={account.email}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting}
                  title={account.email}
                  onClick={() => {
                    setValue('email', account.email);
                    setValue('password', DEMO_PASSWORD);
                    void onSubmit();
                  }}
                >
                  {account.label}
                </Button>
              ))}
            </div>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
