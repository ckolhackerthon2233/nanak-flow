# Environment Variables

Never commit real values. Each app has a committed `.env.example`; copy it to create the real file:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

The API validates its environment with Zod at startup (`apps/api/src/config`) and refuses to start if a required variable is missing or invalid.

## API — `apps/api/.env`

| Variable                    | Required               | Example / default                                          | Purpose                                                                                    |
| --------------------------- | ---------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `NODE_ENV`                  | yes                    | `development`                                              | `development` \| `test` \| `production`                                                    |
| `PORT`                      | no                     | `4000`                                                     | HTTP and Socket.IO port                                                                    |
| `DATABASE_URL`              | yes                    | `postgresql://postgres:postgres@localhost:5432/nanak_flow` | PostgreSQL connection string (local value matches `docker-compose.yml`)                    |
| `CORS_ORIGINS`              | yes                    | `http://localhost:3000`                                    | Comma-separated allowed origins                                                            |
| `APP_WEB_URL`               | yes                    | `http://localhost:3000`                                    | Base URL used in email links                                                               |
| `BETTER_AUTH_SECRET`        | yes*                   | _(generate)_                                               | Session signing secret, ≥ 32 random characters. Generate with `openssl rand -base64 32`    |
| `BETTER_AUTH_URL`           | yes*                   | `http://localhost:4000`                                    | Public base URL of the API (auth callbacks); the web origin when `API_PROXY_ORIGIN` proxies it                                         |
| `EMAIL_DELIVERY_MODE`       | no                     | `log`                                                      | `log` = print emails to the console (no sending); `resend` = send via Resend               |
| `RESEND_API_KEY`            | when mode=`resend`     | `re_xxxxxxxx`                                              | Resend API key                                                                             |
| `RESEND_WEBHOOK_SECRET`     | when webhooks enabled  | `whsec_...`                                                | Verifies Resend delivery webhooks (bounces, complaints)                                    |
| `EMAIL_FROM`                | yes                    | `Nanak Flow <no-reply@example.com>`                        | Sender; the domain must be verified in Resend for real sending                             |
| `EMAIL_REPLY_TO`            | no                     | `support@example.com`                                      | Mailbox that receives replies (passed to Resend as `replyTo`); omitted when empty          |
| `SUPABASE_URL`              | when documents enabled | `https://<project>.supabase.co`                            | Supabase project URL                                                                       |
| `SUPABASE_SERVICE_ROLE_KEY` | when documents enabled | `eyJ...`                                                   | **Server-only** key. Never expose to the web app                                           |
| `SUPABASE_STORAGE_BUCKET`   | no                     | `patient-documents`                                        | Private bucket name                                                                        |
| `FIELD_ENCRYPTION_KEY`      | yes*                   | _(generate)_                                               | Key for field-level encryption of sensitive columns. `openssl rand -base64 32`             |
| `QR_TOKEN_SECRET`           | yes*                   | _(generate)_                                               | Signs the opaque patient QR tokens (QR codes never contain PHI). `openssl rand -base64 32` |
| `AUDIT_RETENTION_YEARS`     | no                     | `7`                                                        | Minimum retention period for audit events                                                  |
| `SEED_DEMO_PASSWORD`        | no (dev only)          | _(defaults to `NanakFlow@Demo2026`)_                       | Password for every demo account created by `pnpm db:seed`, min 10 chars. Never set in prod |

\* Optional in the starter so the API boots without them. Each becomes required once its feature is implemented (auth, encryption, QR issuing); make the Zod schema enforce it at that point.

## Web — `apps/web/.env.local`

| Variable                   | Required | Example                          | Purpose                                       |
| -------------------------- | -------- | -------------------------------- | --------------------------------------------- |
| `NEXT_PUBLIC_API_URL`      | yes      | `http://localhost:4000/api/v1`   | REST base URL used by `src/lib/api-client.ts` |
| `NEXT_PUBLIC_REALTIME_URL` | yes      | `http://localhost:4000/realtime` | Socket.IO namespace URL                       |
| `NEXT_PUBLIC_DEMO_PASSWORD` | no (dev only) | _(empty)_ | Shows one-click demo accounts on `/login`. Never shown in production builds; leave empty outside local dev |
| `API_PROXY_ORIGIN` | no | `https://nanak-flow-api.onrender.com` | Build-time, server-only. Proxies `/api/v1/*` and `/api/auth/*` to the API so auth cookies stay first-party when the web and API are on unrelated domains (see [free-tier-demo.md](free-tier-demo.md)). Must be `https` |

`NEXT_PUBLIC_*` values are embedded in the browser bundle at **build time**. **Never put secrets in them.** The web Docker image takes them as build args (`--build-arg NEXT_PUBLIC_API_URL=...`), so build a separate image per environment.

## Production notes

- Set the variables in your hosting provider's secret manager, not in files.
- `NODE_ENV=production`, with HTTPS URLs for `APP_WEB_URL`, `BETTER_AUTH_URL`, `CORS_ORIGINS` and all `NEXT_PUBLIC_*` values.
- Use a unique `BETTER_AUTH_SECRET`, `FIELD_ENCRYPTION_KEY` and `QR_TOKEN_SECRET` per environment. Rotating the auth secret invalidates sessions; rotating `QR_TOKEN_SECRET` invalidates printed QR codes; rotating `FIELD_ENCRYPTION_KEY` needs a re-encryption migration.
- `EMAIL_DELIVERY_MODE=resend` only in environments meant to send real email. Use a verified domain for `EMAIL_FROM`.

## Adding a variable

1. Add it to the Zod schema in `apps/api/src/config` (or reference it in the web app).
2. Add it with a placeholder to the app's `.env.example`.
3. Document it in this file.
