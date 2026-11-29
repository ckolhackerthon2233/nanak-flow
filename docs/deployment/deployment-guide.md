# Deployment Guide

This guide suggests a deployment approach; any equivalent providers can be used. **Don't deploy with real patient data until you have completed the production checklist and the compliance review.**

## Target topology

```
Browser ──HTTPS──> Web (Next.js)          Vercel or container
   │
   └──HTTPS/WSS──> API (NestJS)           Container: Render / Fly.io / Railway / any Docker host
                      ├──> PostgreSQL     Managed: Supabase / Neon / AWS RDS
                      ├──> Supabase Storage (private bucket)
                      └──> Resend
```

| Component | Suggested hosting                                 | Notes                                                                             |
| --------- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| Web       | Vercel, or a container from `apps/web/Dockerfile` | Set the `NEXT_PUBLIC_*` variables at build time                                   |
| API       | Container from `apps/api/Dockerfile`              | Needs WebSocket support (Socket.IO) and sticky sessions if more than one instance |
| Database  | Managed PostgreSQL 15+ (17 recommended)           | Encryption at rest, automated backups, point-in-time recovery                     |
| Storage   | Supabase Storage                                  | Private bucket `patient-documents`                                                |
| Email     | Resend                                            | Verified sending domain (SPF/DKIM)                                                |

### Cookies and domains

Better Auth uses cookies, so the web and API should share a parent domain, for example `app.example.com` and `api.example.com`. Configure the cookie domain and `sameSite` accordingly, and set `CORS_ORIGINS=https://app.example.com`.

If the web and API can't share a parent domain (for example `*.vercel.app` and `*.onrender.com`), set `API_PROXY_ORIGIN` on the web build so the web origin proxies the API. See [free-tier-demo.md](free-tier-demo.md).

## Docker images

Both Dockerfiles are multi-stage builds on `node:24-alpine` with pnpm via corepack. Build from the repository root:

```bash
docker build -f apps/api/Dockerfile -t nanak-flow-api .
docker build -f apps/web/Dockerfile -t nanak-flow-web   --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/api/v1   --build-arg NEXT_PUBLIC_REALTIME_URL=https://api.example.com/realtime .
```

| Image | What it contains                                                                                        | Start command             | Port |
| ----- | ------------------------------------------------------------------------------------------------------- | ------------------------- | ---- |
| API   | Production deps only (`pnpm deploy --prod`), the compiled `dist/` including the generated Prisma client | `node dist/main.js`       | 4000 |
| Web   | Next.js `standalone` output, `.next/static` and `public`                                                | `node apps/web/server.js` | 3000 |

- Both run as the unprivileged `node` user.
- Runtime secrets (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, ...) are passed as environment variables at run time, never baked into the image. `.dockerignore` excludes every `.env` file.
- `NEXT_PUBLIC_*` values are compiled into the web bundle, so build one web image per environment.
- The API image does not run migrations on start. Run `prisma migrate deploy` as a separate release step (see below).

## Release process

1. CI runs `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`.
2. Build images: `docker build -f apps/api/Dockerfile .` and `docker build -f apps/web/Dockerfile .`. The build context is the repository root, because the apps depend on `packages/shared`.
3. Run migrations **before** starting the new API version:
   ```bash
   pnpm --filter @nanak-flow/api exec prisma migrate deploy
   ```
   Never run `migrate dev` or `migrate reset` against production.
4. Deploy the API, then confirm `GET /api/v1/health` returns OK.
5. Deploy the web app.
6. Smoke test: log in, open a portal, and check the Socket.IO connection.

Never run the seed in production. Production users are created through the admin flow; create the first `SUPER_ADMIN` with a dedicated one-off script.

## Production checklist

**Configuration**

- [ ] All variables set in the secret manager (see [environment-variables.md](environment-variables.md))
- [ ] `NODE_ENV=production`, with HTTPS URLs everywhere
- [ ] Unique, strong `BETTER_AUTH_SECRET`
- [ ] `EMAIL_DELIVERY_MODE=resend` with a verified domain
- [ ] Swagger UI disabled or protected in production

**Security**

- [ ] HTTPS and HSTS; secure, httpOnly cookies
- [ ] CORS restricted to the production web origin
- [ ] Rate limiting on auth endpoints
- [ ] Security headers on the API and web
- [ ] The database role used by the API cannot `UPDATE`/`DELETE` `audit_log`
- [ ] Database not publicly reachable (private network or IP allow-list)
- [ ] Supabase service-role key only on the API
- [ ] Logs contain no PHI, tokens or passwords

**Reliability**

- [ ] Automated daily backups and point-in-time recovery; **restore tested**
- [ ] Health-check monitoring and alerting
- [ ] Centralised log collection with retention policy
- [ ] Error tracking (no PHI in payloads)

**Compliance**

- [ ] Applicable health-data regulations identified (e.g. HIPAA, GDPR, local laws)
- [ ] Business associate / data processing agreements with providers that handle PHI (hosting, database, storage, email)
- [ ] Data residency requirements met by the chosen regions
- [ ] Audit log retention period defined
- [ ] Access review process for break-glass events

This guide doesn't constitute legal or compliance advice. Consult the applicable regulations and qualified advisers.

## Rollback

- **Application:** redeploy the previous image tag.
- **Database:** migrations should be backward compatible (add → backfill → switch → drop), so the previous API version still works after a migration. If a migration has to be undone, write a new forward migration. Restoring from a backup is a last resort.
