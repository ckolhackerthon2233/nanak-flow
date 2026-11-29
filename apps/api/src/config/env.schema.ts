import { z } from 'zod';

const commaSeparatedUrls = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

/** Treats an empty string (common in .env files) as unset. */
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value ? value : undefined));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    CORS_ORIGINS: commaSeparatedUrls,
    APP_WEB_URL: z.url(),

    // Required in production. Without a secret Better Auth falls back to an insecure dev default.
    BETTER_AUTH_SECRET: optionalString.pipe(z.string().min(32).optional()),
    BETTER_AUTH_URL: optionalString.pipe(z.url().optional()),

    EMAIL_DELIVERY_MODE: z.enum(['log', 'resend']).default('log'),
    RESEND_API_KEY: optionalString,
    RESEND_WEBHOOK_SECRET: optionalString,
    EMAIL_FROM: z.string().min(3),
    // Optional mailbox that receives replies (Resend `replyTo`). EMAIL_FROM is usually no-reply.
    EMAIL_REPLY_TO: optionalString.pipe(z.email().optional()),

    SUPABASE_URL: optionalString.pipe(z.url().optional()),
    SUPABASE_SERVICE_ROLE_KEY: optionalString,
    SUPABASE_STORAGE_BUCKET: z.string().default('patient-documents'),

    // Used by later prompts (field encryption, QR tokens, audit retention).
    FIELD_ENCRYPTION_KEY: optionalString,
    QR_TOKEN_SECRET: optionalString,
    AUDIT_RETENTION_YEARS: z.coerce.number().int().min(1).default(7),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && !env.BETTER_AUTH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['BETTER_AUTH_SECRET'],
        message: 'BETTER_AUTH_SECRET is required in production',
      });
    }
    if (env.EMAIL_DELIVERY_MODE === 'resend' && !env.RESEND_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['RESEND_API_KEY'],
        message: 'RESEND_API_KEY is required when EMAIL_DELIVERY_MODE=resend',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Parses the environment and throws one readable error listing every problem. */
export function validateEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
