---
name: backend-development
description: Build or change server-side code in nanak-flow — REST/HTTP APIs, business logic, auth, background jobs, integrations. Use whenever the task touches endpoints, services, or server configuration.
---

# Backend development

## Before writing code

1. Check what exists (`package.json` / `requirements.txt`, existing routes, folder layout) and follow it.
2. The backend is `apps/api` (`@nanak-flow/api`): **NestJS** (ESM, so relative imports end in `.js`), **Prisma 7** with `@prisma/adapter-pg` on **PostgreSQL**, **Zod** for env and input validation (`common/pipes/zod-validation.pipe.ts`), **Socket.IO** for realtime, **Swagger** at `/api/docs`, and **Vitest** for tests. Lint is oxlint.
3. Conventions already in place: routes under `/api/v1`; success `{ data }`; errors `{ error: { code, message, details? } }` from `common/filters/all-exceptions.filter.ts` with domain errors in `common/errors`; env read through `config/app-config.ts`, never `process.env` directly; email only through `notifications/email/email.service.ts` (Resend, or `log` mode); realtime rooms only through the helpers in `realtime/realtime.events.ts`.
4. Security rules for this hospital system: check the permission (`@RequirePermissions`, from `@nanak-flow/shared`), take `hospitalId` from the session and never the request, check the clinical relationship for clinical data, audit PHI access, and never put PHI in logs, QR codes, realtime payloads or emails. See `docs/architecture/security-and-access-control.md`.

## Layering

Keep these separate so logic can be tested without HTTP:

- **Routes/controllers**: parse and validate input, call a service, shape the response. No business logic here.
- **Services**: business rules. They don't know about HTTP request/response objects.
- **Repositories/data access**: the only layer that talks to the database.

Group by feature: `src/modules/<feature>/{routes,service,repo,schema}.ts`.

## API design

- Use resource-oriented REST: `GET /tasks`, `POST /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id`.
- Return correct status codes: 200/201/204 for success, 400 for validation errors, 401 when not logged in, 403 when not allowed, 404, 409 for conflicts, 500 only for real bugs.
- Use one consistent error shape: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`.
- Paginate any list endpoint (`?limit=&cursor=`). Never return unbounded lists.
- Validate **every** input (body, params, query) with a schema at the boundary. Never trust the client.

## Auth and security

- Hash passwords with bcrypt or argon2. Never store or log plaintext passwords.
- Check authorisation in the service layer: "is this user allowed to touch _this_ record?" Being logged in isn't enough.
- Secrets live in environment variables. Commit a `.env.example` but never `.env`.
- Use parameterised queries or an ORM only. Never build SQL by string concatenation.
- Set CORS to explicit origins, rate-limit auth endpoints, and use secure cookies (`httpOnly`, `secure`, `sameSite`).

## Errors and logging

- Use one central error handler. Throw typed errors (`NotFoundError`, `ForbiddenError`) from services, and map them to HTTP responses in one place.
- Write structured logs (pino or similar) with a request ID. Don't log tokens, passwords, or personal data.
- Never send stack traces to the client in production.

## Config

- Validate environment variables at startup with a schema, and fail fast with a clear message if one is missing.

## Done means

- Type-check and lint pass.
- Services have unit tests, and endpoints have at least one integration test covering success plus the main failure (see the `testing` skill).
- Any schema change has a migration (see the `database` skill).
- You actually started the server and called the endpoint. If you couldn't, say so.
