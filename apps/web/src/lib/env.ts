import { z } from 'zod';

/**
 * Public (browser-visible) configuration. Only NEXT_PUBLIC_* values belong here;
 * Next.js inlines them at build time. Never put secrets in NEXT_PUBLIC_* vars.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.url().default('http://localhost:4000/api/v1'),
  NEXT_PUBLIC_REALTIME_URL: z.url().default('http://localhost:4000/realtime'),
});

export const publicEnv = publicEnvSchema.parse({
  // Referenced individually so Next.js can inline them.
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || undefined,
  NEXT_PUBLIC_REALTIME_URL: process.env.NEXT_PUBLIC_REALTIME_URL || undefined,
});
