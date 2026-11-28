# Backend 01 — Project Foundation (verify and extend)

## 1. Goal

The NestJS API foundation was scaffolded during repository initialisation. Verify it works end to end and add the cross-cutting production concerns (request IDs, structured logging, security headers, rate limiting, base seed) every later feature depends on. **Do not recreate what already exists.**

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/system-overview.md`
- `docs/architecture/api-architecture.md`
- `docs/architecture/technology-stack.md`
- `docs/deployment/local-development.md`

## 3. Scope

**In**

- Audit the existing `apps/api` structure against `api-architecture.md` and fix any drift.
- Request ID middleware (`x-request-id`: accept the incoming header if it's a valid UUID, otherwise generate one; echo it in the response).
- Structured logging with `nestjs-pino` (pretty in dev, JSON in prod), with the request ID in every log line, and redaction of `authorization`, `cookie`, `password`, `token`, and `*.qrToken`.
- `helmet` security headers, strict CORS from `CORS_ORIGINS`, `@nestjs/throttler` (global default 100 req/min per IP; stricter limits applied later to auth routes).
- Graceful shutdown (`app.enableShutdownHooks()`, Prisma disconnect).
- Base seed script (`prisma/seed.ts`): one Hospital, a few Departments, Wards, and Beds.
- Shared building blocks in `src/common`: `@CurrentUser()`, `@RequirePermissions()`, and a `@Public()` decorator placeholder (guards are implemented in 02), plus a pagination helper (cursor-based) and `NotFoundError`/`ForbiddenError`/`ConflictError`/`DomainValidationError` typed errors mapped by the existing exception filter.

**Out**: authentication (02) and every domain module.

## 4. Data model

Extend the minimal `Hospital` model and add structural entities:

```prisma
model Hospital {
  id          String       @id @default(uuid())
  code        String       @unique            // short slug, e.g. "NFH"
  name        String
  timezone    String       @default("UTC")
  isActive    Boolean      @default(true)
  createdAt   DateTime     @default(now()) @db.Timestamptz
  updatedAt   DateTime     @updatedAt @db.Timestamptz
  departments Department[]
  wards       Ward[]
}

model Department {
  id         String   @id @default(uuid())
  hospitalId String
  hospital   Hospital @relation(fields: [hospitalId], references: [id])
  code       String
  name       String
  isActive   Boolean  @default(true)
  createdAt  DateTime @default(now()) @db.Timestamptz
  updatedAt  DateTime @updatedAt @db.Timestamptz
  @@unique([hospitalId, code])
  @@index([hospitalId])
}

model Ward {
  id           String   @id @default(uuid())
  hospitalId   String
  departmentId String?
  code         String
  name         String
  type         WardType @default(GENERAL)
  beds         Bed[]
  // timestamps …
  @@unique([hospitalId, code])
  @@index([hospitalId])
}

enum WardType { GENERAL ICU MATERNITY PAEDIATRIC SURGICAL EMERGENCY ISOLATION }

model Bed {
  id         String    @id @default(uuid())
  hospitalId String
  wardId     String
  label      String
  status     BedStatus @default(AVAILABLE)
  // timestamps …
  @@unique([wardId, label])
  @@index([hospitalId, status])
}

enum BedStatus { AVAILABLE OCCUPIED CLEANING OUT_OF_SERVICE }
```

Map table names with `@@map("snake_case_plural")` and columns with `@map` where needed, consistently with the existing schema. Create the migration `foundation_structure`.

## 5. API endpoints

| Method | Path                   | Permission | Description                                       |
| ------ | ---------------------- | ---------- | ------------------------------------------------- |
| GET    | `/api/v1/health`       | public     | Liveness (exists: verify)                         |
| GET    | `/api/v1/health/ready` | public     | Readiness: DB ping; returns 503 if the DB is down |

Admin CRUD for hospitals, departments, wards, and beds lives in the admin work (02/09). This prompt only adds the models and seed.

## 6. Business rules

- Every new tenant-owned model **must** have `hospitalId` plus an index that starts with `hospitalId`.
- Readiness must never leak connection strings or stack traces.
- Any log field that may contain PHI must be redacted. When in doubt, don't log it.
- The seed must be idempotent (`upsert` by unique keys) and must never create real personal data.

## 7. Audit & notifications

None in this prompt. Audit infrastructure arrives in 12. Leave a `// TODO(audit)` only where a later prompt will plug in.

## 8. Tests required

- `health.e2e-spec.ts`: `GET /health` returns 200; `GET /health/ready` returns 200 with the DB up.
- `request-id.spec.ts`: generates an ID when missing; echoes a valid incoming ID; replaces an invalid one.
- `exception-filter.spec.ts`: maps `NotFoundError` → 404, Zod error → 400 with `details`, unknown error → 500 with no stack trace in the body.
- `env.spec.ts`: startup fails with a clear message when `DATABASE_URL` is missing.

## 9. Acceptance criteria

- [ ] `pnpm --filter @nanak-flow/api lint`, `typecheck`, `build`, and `test` pass.
- [ ] Responses carry the `x-request-id` header and Helmet headers.
- [ ] Logs are JSON in production mode with sensitive fields redacted.
- [ ] Throttling returns 429 with the standard error shape.
- [ ] `pnpm db:migrate` and `pnpm db:seed` succeed twice in a row.
- [ ] Swagger at `/api/docs` still loads.
