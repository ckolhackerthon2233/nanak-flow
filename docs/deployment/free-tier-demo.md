# Free-tier demo hosting

This is a zero-cost setup for a **demo with synthetic data only**. Free tiers don't meet the production checklist in [deployment-guide.md](deployment-guide.md): there's no point-in-time recovery, no BAA, and the API sleeps when idle. Never load real patient data into it.

| Part     | Host                         | Notes                                                    |
| -------- | ---------------------------- | -------------------------------------------------------- |
| Web      | Vercel Hobby                 | `apps/web/vercel.json` builds the shared package first   |
| API      | Render free web service      | `render.yaml` Blueprint, Docker image `apps/api/Dockerfile` |
| Database | Neon free Postgres           | Use the **pooled** connection string with `sslmode=require` |

## How requests flow

The browser only talks to the Vercel origin. `API_PROXY_ORIGIN` makes Next rewrite `/api/v1/*` and `/api/auth/*` to the Render API ([api-proxy.ts](../../apps/web/src/lib/api-proxy.ts)). This keeps the Better Auth session cookie first-party, so browsers that block third-party cookies don't block it, even though `*.vercel.app` and `*.onrender.com` are unrelated domains.

Known limits:

- **Cold starts.** Render free services sleep after 15 minutes idle. The first request afterwards takes about a minute.
- **No realtime.** Vercel rewrites can't carry WebSockets, so Socket.IO isn't available in this setup. The UI doesn't depend on it yet.
- **Email stays in log mode.** `EMAIL_DELIVERY_MODE=log` is fixed in `render.yaml`.

## Steps

### 1. Database (Neon)

1. Create a Neon project in the region closest to your Render region.
2. Copy the pooled connection string (`postgresql://...-pooler.../neondb?sslmode=require`).
3. From your machine, apply the migrations and seed the synthetic demo data. The seed refuses to run with `NODE_ENV=production`, so run it locally:

   ```bash
   export DATABASE_URL='<neon pooled url>'
   export SEED_DEMO_PASSWORD='<choose a demo password, 10+ chars>'
   pnpm --filter @nanak-flow/api db:deploy
   pnpm db:seed
   ```

   Don't commit the URL, and clear it from your shell afterwards.

### 2. API (Render)

1. In Render, go to **New → Blueprint** and pick this repository. Render reads `render.yaml`.
2. Fill in the `sync: false` variables. `<web>` is your Vercel production domain, for example `nanak-flow.vercel.app`.

   | Variable          | Value                   |
   | ----------------- | ----------------------- |
   | `DATABASE_URL`    | the Neon pooled URL     |
   | `CORS_ORIGINS`    | `https://<web>`         |
   | `APP_WEB_URL`     | `https://<web>`         |
   | `BETTER_AUTH_URL` | `https://<web>`         |

   Render generates `BETTER_AUTH_SECRET`, `FIELD_ENCRYPTION_KEY` and `QR_TOKEN_SECRET`. Don't regenerate them after data exists, or the encrypted fields and issued QR tokens stop working.

3. After the deploy, check that `https://<api>.onrender.com/api/v1/health` responds.

### 3. Web (Vercel)

1. Import the repository and set **Root Directory** to `apps/web`. Make sure the production branch contains `apps/web/vercel.json`.
2. Set the environment variables, which are read at build time:

   | Variable                   | Value                                   |
   | -------------------------- | --------------------------------------- |
   | `API_PROXY_ORIGIN`         | `https://<api>.onrender.com`            |
   | `NEXT_PUBLIC_API_URL`      | `https://<web>/api/v1`                  |
   | `NEXT_PUBLIC_REALTIME_URL` | `https://<api>.onrender.com/realtime`   |

   Leave `NEXT_PUBLIC_DEMO_PASSWORD` unset. Demo passwords must never ship in a public bundle.

3. Redeploy. These values are inlined at build time, so changing them requires a new build.

### 4. Sign in

Use the seeded demo accounts with the `SEED_DEMO_PASSWORD` you chose. If the first attempt times out, the API was asleep, so wait a moment and retry.
