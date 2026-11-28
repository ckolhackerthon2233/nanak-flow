# 00 — Project Context

Shared context for every implementation prompt. Read it before starting any prompt in `frontend/` or `backend/`.

## Product

**Nanak Flow** is a Hospital Patient Records and Access Management System. Each patient has one identity and one central record, which several role-specific portals read and update. Who can see what depends on three things: their **permissions**, their **hospital**, and their **clinical responsibility** for the patient.

The MVP runs a single hospital. The data model is multi-hospital ready (`hospitalId` on every tenant table), so adding hospitals later needs no schema rewrite.

## Portals and roles

| Portal         | Route         | Primary roles                      | Purpose                                                                         |
| -------------- | ------------- | ---------------------------------- | ------------------------------------------------------------------------------- |
| Administration | `/admin`      | `SUPER_ADMIN`, `HOSPITAL_ADMIN`    | Users, departments, wards and beds, catalogs, audit review, analytics           |
| Reception      | `/reception`  | `RECEPTIONIST`                     | Register patients, search, issue QR cards, book appointments, check patients in |
| Doctor         | `/doctor`     | `DOCTOR`                           | Queue, consultations, notes, diagnoses, lab orders, prescriptions               |
| Nursing        | `/nursing`    | `NURSE`                            | Ward board, admissions, vitals, nursing notes, medication administration        |
| Laboratory     | `/laboratory` | `LAB_TECHNICIAN`                   | Work list, sample collection, enter and verify results                          |
| Pharmacy       | `/pharmacy`   | `PHARMACIST`                       | Prescription queue, dispensing, inventory                                       |
| Billing        | `/billing`    | `BILLING_OFFICER`                  | Invoices, payments, receipts                                                    |
| Patient        | `/patient`    | `PATIENT`                          | Own profile, appointments, results, prescriptions, invoices, own QR             |
| QR scanner     | `/scan`       | Any staff role with `patient:read` | Scan a patient QR card to open their record                                     |

## Repository layout

```
apps/
  web/        Next.js App Router frontend (port 3000)
  api/        NestJS backend (port 4000, prefix /api/v1, Swagger at /api/docs)
packages/
  shared/     @nanak-flow/shared — roles, permissions, role→permission map, shared Zod schemas and types
docs/         Architecture, prompts, deployment
docker-compose.yml   Local PostgreSQL
```

## Key decisions (binding)

- **Validation** uses Zod, with schemas shared through `@nanak-flow/shared`. Don't use class-validator.
- **Error shape**, used by every error response:
  `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`
- **Auth** is Better Auth, hosted in the API at `/api/auth/*`, using the Prisma adapter and httpOnly session cookies. The web app uses the Better Auth client.
- **Access control** has three layers, and access is denied by default:
  1. RBAC: the user's role must grant the permission (`resource:action`).
  2. Hospital scope: `hospitalId` comes from the user's `StaffMembership`, never from client input.
  3. Clinical relationship: full clinical data is only visible to staff on the patient's care team, on an active encounter, or assigned to the patient's ward. Emergency break-glass access needs a stated reason, is audited, and is flagged for review.
- **QR codes** contain only an opaque token, `nanakflow:p:<token>`. They never contain PHI, a name, an MRN, or a date of birth. Only the SHA-256 hash of the token is stored.
- **Audit logging** is append-only. It records every PHI read or write, login, QR scan, and break-glass event.
- **Email** goes through Resend via `EmailService`. `EMAIL_DELIVERY_MODE=log` (the default) only logs. Emails never contain diagnoses or results.
- **Medical records** are never hard-deleted. Corrections are amendments. Clinical tables use soft delete (`deletedAt`).
- **Documents** are stored in a private Supabase Storage bucket and served only through short-lived signed URLs issued by the API.
- **Realtime** uses a Socket.IO gateway with an authenticated handshake, and rooms per hospital and per department or ward.
- **State on the web**: server state lives in TanStack Query. Zustand holds UI state only.

## Conventions

**Backend**

- Domain code lives in `src/modules/<feature>/` as `controller → service → Prisma`. Business rules and access checks go in services.
- Controllers validate input with `ZodValidationPipe`, apply guards and decorators, and return DTO-shaped data. They contain no logic.
- Throw typed errors. The global exception filter maps them to the standard error shape.
- Every endpoint is documented in Swagger.
- Every list endpoint is paginated.

**Frontend**

- Feature code lives in `src/features/<feature>/{components,hooks,api,schemas}`. Shared UI goes in `src/components/shared`, and shadcn primitives in `src/components/ui`.
- All HTTP calls go through `src/lib/api-client.ts`.
- Handle loading, error, and empty states.
- Accessibility to WCAG AA: semantic HTML, labelled inputs, full keyboard support.

**General**

- TypeScript strict mode, with no `any`.
- Don't hardcode secrets. Add every new variable to `.env.example` and to [environment-variables.md](../deployment/environment-variables.md).
- Implement one prompt per branch, using Conventional Commits.

## Definition of done

A prompt is complete when:

- [ ] Its acceptance criteria are met.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass.
- [ ] Every new endpoint enforces permission, hospital scope and, for clinical data, the clinical relationship, and writes audit events for PHI access.
- [ ] Tests cover the main workflow plus the denied-access cases.
- [ ] Prisma schema changes ship with a migration, and the seed is updated if needed.
- [ ] Swagger and shared schemas are updated.
- [ ] Docs are updated if an architectural decision changed.
- [ ] The feature was run locally and checked by hand. If it wasn't, say so.
