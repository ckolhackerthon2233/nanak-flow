import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import type { AppConfig } from '../config/app-config.js';
import type { PrismaClient } from '../generated/prisma/client.js';

/** Injection token for the Better Auth instance. */
export const AUTH = Symbol('AUTH');

/**
 * Better Auth, hosted inside the API at `/api/auth/*` (mounted in app.setup.ts).
 * Public sign-up is disabled: staff are created by admins and patient logins are
 * linked by reception (docs/architecture/security-and-access-control.md).
 */
export function createAuth(prisma: PrismaClient, config: AppConfig) {
  return betterAuth({
    appName: 'Nanak Flow',
    baseURL: config.BETTER_AUTH_URL,
    secret: config.BETTER_AUTH_SECRET,
    basePath: '/api/auth',
    trustedOrigins: [...config.CORS_ORIGINS],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60 },
    advanced: {
      database: { generateId: 'uuid' },
      useSecureCookies: config.NODE_ENV === 'production',
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
