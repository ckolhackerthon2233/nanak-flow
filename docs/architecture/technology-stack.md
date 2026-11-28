# Technology Stack

Exact versions are pinned in each workspace's `package.json`. This document explains **what** each library is for and **why** it was chosen. Don't add a library that duplicates one listed here.

## Tooling

| Tool                    | Purpose                                                        |
| ----------------------- | -------------------------------------------------------------- |
| pnpm workspaces         | Monorepo package management (`apps/*`, `packages/*`)           |
| TypeScript (strict)     | All code in every workspace                                    |
| ESLint + Prettier       | Linting and formatting; run with `pnpm lint` and `pnpm format` |
| Docker / Docker Compose | Local PostgreSQL; production images for `api` and `web`        |
| Node.js LTS             | Runtime (see `engines` in the root `package.json`)             |

## Frontend — `apps/web`

| Library               | Used for                                                                  | Notes                                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next.js (App Router)  | Routing, layouts, SSR/RSC                                                 | Route groups `(auth)` and `(portals)`                                                                                                                                                                                                                                        |
| Tailwind CSS v4       | Styling                                                                   | Design tokens set via CSS variables in `globals.css`                                                                                                                                                                                                                         |
| shadcn/ui             | Accessible UI primitives on Base UI (`@base-ui/react`, `base-nova` style) | Copied into `src/components/ui`; owned by us. Base UI uses a `render` prop instead of Radix `asChild`; for link-styled buttons use `buttonVariants()` on a `Link`. If `shadcn add` fails with a corepack error, run `shadcn view <name>` and add the files and deps manually |
| Lucide React          | Icons                                                                     | Only icon set used                                                                                                                                                                                                                                                           |
| TanStack Query        | Server state: fetching, caching, mutations                                | Only way to load server data                                                                                                                                                                                                                                                 |
| Zustand               | Client UI state (sidebar, active ward filter, scanner state)              | Never cache server data here                                                                                                                                                                                                                                                 |
| React Hook Form + Zod | Forms and validation                                                      | Uses schemas from `@nanak-flow/shared`                                                                                                                                                                                                                                       |
| Framer Motion         | Small transitions and micro-interactions                                  | Respect `prefers-reduced-motion`                                                                                                                                                                                                                                             |
| Apache ECharts        | Analytics charts in admin dashboards                                      | Load lazily                                                                                                                                                                                                                                                                  |
| html5-qrcode          | Camera QR scanning at `/scan`                                             | Client component only                                                                                                                                                                                                                                                        |
| qrcode                | Generating QR images for patient cards                                    | Encodes the opaque token only                                                                                                                                                                                                                                                |
| better-auth (client)  | Sign-in, session, sign-out                                                | Talks to the API at `NEXT_PUBLIC_AUTH_URL`                                                                                                                                                                                                                                   |
| socket.io-client      | Realtime updates                                                          | Wrapped in `src/lib/socket.ts`                                                                                                                                                                                                                                               |

## Backend — `apps/api`

| Library                                                        | Used for                                                     | Notes                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------- |
| NestJS                                                         | Modular HTTP framework, DI, guards, pipes                    | Global prefix `/api/v1`                            |
| Prisma ORM                                                     | Schema, migrations, type-safe queries                        | Schema at `apps/api/prisma/schema.prisma`          |
| PostgreSQL                                                     | Primary database                                             | v17 locally via Docker                             |
| Zod                                                            | Env validation and request validation                        | `ZodValidationPipe`; no class-validator            |
| Better Auth                                                    | Authentication, sessions, password reset, email verification | Mounted at `/api/auth/*`, Prisma adapter           |
| Socket.IO (`@nestjs/websockets`, `@nestjs/platform-socket.io`) | Realtime gateway                                             | Authenticated handshake, hospital/department rooms |
| Swagger (`@nestjs/swagger`)                                    | OpenAPI docs                                                 | UI at `/api/docs`                                  |
| Resend                                                         | Transactional email                                          | Behind `EmailService`; `log` mode by default       |
| Supabase Storage (`@supabase/supabase-js`)                     | Patient documents                                            | Private bucket, signed URLs only                   |
| Jest + Supertest                                               | Unit and e2e tests                                           | NestJS default test runner                         |

## Integrations

| Service          | Required for             | Local default                                          |
| ---------------- | ------------------------ | ------------------------------------------------------ |
| Resend           | Sending real email       | `EMAIL_DELIVERY_MODE=log`: emails are logged, not sent |
| Supabase Storage | Document upload/download | Optional until the documents feature is built          |
| PostgreSQL       | Everything               | Docker Compose service                                 |

## Selection rationale

| Decision                                | Alternatives considered       | Reason                                                                         |
| --------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------ |
| NestJS over Express/Fastify             | Express, Fastify, tRPC        | Module structure, DI and guards suit a large domain with many permission rules |
| Prisma                                  | Drizzle, TypeORM              | Mature migrations, strong types, first-class Better Auth adapter               |
| Better Auth                             | Auth.js, Clerk, Supabase Auth | Self-hosted (PHI stays with us), Prisma adapter, works with a separate API     |
| Zod everywhere                          | class-validator               | One schema shared by client and server                                         |
| TanStack Query + Zustand                | Redux                         | Clear split between server state and UI state, with little boilerplate         |
| Single database, row-level `hospitalId` | DB-per-tenant                 | Simple for the MVP; can be hardened later with Postgres RLS                    |

## Adding a dependency

1. Check that this table doesn't already cover the need.
2. Prefer a well-maintained, widely used library that is compatible with the current Node, Next.js and NestJS versions.
3. Install it with `pnpm --filter <workspace> add <pkg>`.
4. If it's a significant library, add it to this document.
