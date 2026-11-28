# Nanak Flow

Hospital patient records and access management system. It is multi-hospital: every tenant record carries a `hospitalId`.

**Read [docs/README.md](docs/README.md) first.** It indexes the architecture, security model, deployment guides and the step-by-step build prompts.

## Layout

- `apps/web`: Next.js 16 (App Router), Tailwind 4, shadcn/ui on Base UI, TanStack Query, Zustand, React Hook Form + Zod.
- `apps/api`: NestJS (ESM), Prisma 7 + PostgreSQL, Socket.IO, Swagger at `/api/docs`, Vitest.
- `packages/shared`: roles, permissions, Zod schemas and QR helpers used by both apps. Build it before the apps.

Use pnpm workspace names: `pnpm --filter @nanak-flow/api test`, `pnpm --filter @nanak-flow/web dev`.

## Skills

Use the matching skill in `.claude/skills/` before you start: `frontend-development`, `backend-development`, `database`, `testing`, `git-workflow`.

## Rules

- Follow the architecture in `docs/architecture`. Follow existing patterns in the repo; keep changes focused.
- Keep frontend and backend separate. The web talks to the API only over HTTP and Socket.IO, and never imports from `apps/api`.
- Put code that both apps need in `packages/shared`, and don't duplicate it.
- Enforce RBAC and patient privacy **in the API**. Check the permission, the hospital scope (taken from the session, never the request) and the clinical relationship, and deny by default. The UI only hides what it can't use.
- Never put PHI in QR codes, URLs, logs, realtime payloads or email bodies. QR codes hold only an opaque token (`nanakflow:p:<token>`) that the API resolves after an auth check, and the lookup is audited.
- Audit every PHI read and write.
- Send email only through the Resend email service in `apps/api`. Keep `EMAIL_DELIVERY_MODE=log` outside environments meant to send real email.
- Validate every input with Zod (or DTOs at the API boundary). Return errors as `{ error: { code, message, details? } }` through the global filter, and never leak stack traces or PHI.
- Write tests with every feature or fix, and run lint, typecheck, test and build before calling work done.
- Never hardcode secrets or invent credentials. Add new variables to `.env.example` with placeholders, and never commit `.env`.
- Update the docs in the same change when you change architecture, env variables, roles or permissions.
