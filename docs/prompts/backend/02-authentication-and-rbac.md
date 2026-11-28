# Backend 02 — Authentication and RBAC

## 1. Goal

Add authentication with Better Auth mounted inside NestJS, plus a three-layer authorisation model: **RBAC permission + hospital scope + clinical relationship**. After this prompt every endpoint is deny-by-default.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md` (authoritative)
- `docs/architecture/api-architecture.md`
- `docs/architecture/database-design.md`
- Prompt `01-project-foundation.md` (must be done)
- `packages/shared/src/` (`ROLES`, `PERMISSIONS`, role → permission map)

## 3. Scope

**In**

- Better Auth with the Prisma adapter, email + password, httpOnly secure cookies, session table, email verification, and password reset (emails sent through `EmailService`).
- Mount the Better Auth handler at `/api/auth/*` (outside the `/api/v1` prefix; exclude it from the global prefix and body parser as Better Auth requires).
- `StaffMembership`, which links a user to a hospital with roles and optional department/ward assignments.
- Global guards: `AuthGuard` → `PermissionsGuard` → (per-service) clinical access checks.
- `AccessContext` resolved per request: `{ userId, hospitalId, roles, permissions, staffMembershipId?, patientId? }`.
- Break-glass endpoint.
- Admin endpoints to invite staff and manage memberships.

**Out**: SSO/OAuth, MFA (leave an extension point), and multi-hospital switching UI (the API accepts an `x-hospital-id` header only when the user holds a membership in that hospital).

## 4. Data model

Generate the Better Auth tables (`user`, `session`, `account`, `verification`) using the Better Auth CLI/Prisma schema, then add:

```prisma
model StaffMembership {
  id            String   @id @default(uuid())
  userId        String
  hospitalId    String
  roles         Role[]
  departmentIds String[] // assignment scope
  wardIds       String[]
  isActive      Boolean  @default(true)
  invitedById   String?
  createdAt     DateTime @default(now()) @db.Timestamptz
  updatedAt     DateTime @updatedAt @db.Timestamptz
  @@unique([userId, hospitalId])
  @@index([hospitalId])
}

enum Role { SUPER_ADMIN HOSPITAL_ADMIN RECEPTIONIST DOCTOR NURSE LAB_TECHNICIAN PHARMACIST BILLING_OFFICER PATIENT }

model BreakGlassAccess {
  id          String   @id @default(uuid())
  hospitalId  String
  userId      String
  patientId   String
  reason      String
  expiresAt   DateTime @db.Timestamptz
  createdAt   DateTime @default(now()) @db.Timestamptz
  @@index([hospitalId, patientId, userId, expiresAt])
}
```

Patient users link to `Patient.userId` (added in 03). `SUPER_ADMIN` is platform-level: store it on the user record (`user.platformRole`), not on a membership.

## 5. API endpoints

| Method | Path                          | Permission            | Description                                                 |
| ------ | ----------------------------- | --------------------- | ----------------------------------------------------------- |
| *      | `/api/auth/*`                 | public                | Better Auth (sign-in, sign-out, session, reset, verify)     |
| GET    | `/api/v1/me`                  | authenticated         | Current user, active hospital, roles, permissions           |
| POST   | `/api/v1/staff/invitations`   | `staff:create`        | Invite a staff member by email with roles                   |
| GET    | `/api/v1/staff`               | `staff:read`          | List memberships in the current hospital (paginated)        |
| PATCH  | `/api/v1/staff/:membershipId` | `staff:update`        | Change roles/assignments/active flag                        |
| POST   | `/api/v1/break-glass`         | `patient:break_glass` | `{ patientId, reason }` → temporary access (default 60 min) |

## 6. Business rules & access control

- **Deny by default**: the global `AuthGuard` rejects with 401 unless the route is `@Public()`. `PermissionsGuard` rejects with 403 unless every permission in `@RequirePermissions()` is held.
- Permissions come from the role → permission map in `@nanak-flow/shared`. **Never** read roles or permissions from the client.
- `hospitalId` comes from the active `StaffMembership`, never from the request body. Every service query filters by `ctx.hospitalId`.
- Clinical relationship (enforced in services through a reusable `ClinicalAccessService.assertCanAccessPatient(ctx, patientId, purpose)`). Access is allowed if any of these holds:
  1. the user is on the patient's active `CareTeamAssignment`;
  2. the user is the clinician on an open `Encounter` for the patient;
  3. the user is a nurse assigned to the ward where the patient is currently admitted;
  4. the role's job requires it (reception: demographics only; lab: only patients with orders in their queue; pharmacy: only patients with active prescriptions; billing: billing data only);
  5. there is an unexpired `BreakGlassAccess`.
- Break-glass requires a reason of at least 15 characters, is time-boxed, notifies `HOSPITAL_ADMIN` users, and every access under it is audited with `breakGlass: true`.
- A `PATIENT` may only access their own record, via `Patient.userId === ctx.userId`.
- Deactivated memberships lose access immediately (checked on every request, not cached past the session).
- Rate-limit `/api/auth/sign-in*` and reset endpoints to 5 per minute per IP+email.
- Use generic auth error messages ("Invalid email or password"). Don't reveal whether an account exists.
- Invitations expire after 72 hours and accept only once.

## 7. Audit & notifications

- Audit: `auth.login.success`, `auth.login.failure`, `auth.logout`, `auth.password_reset`, `staff.invited`, `staff.membership_updated`, `break_glass.granted`.
- Email (`EmailService`): `staff-invitation`, `email-verification`, `password-reset`, `password-changed`.
- Realtime: `break_glass.granted` to the `hospital:<id>:admins` room.

## 8. Tests required

- `auth-guard.spec.ts`: unauthenticated → 401; `@Public()` route → 200.
- `permissions-guard.spec.ts`: missing permission → 403; all present → pass.
- `clinical-access.spec.ts`: care team allowed; unrelated doctor denied; ward nurse allowed for admitted patient only; break-glass allowed until expiry then denied; patient can read self, not others.
- `hospital-scope.e2e-spec.ts`: a user from hospital A cannot read hospital B data even when guessing IDs (returns 404, not 403, to avoid confirming existence).
- `break-glass.e2e-spec.ts`: short reason → 400; valid → access + audit row + admin notification.
- `invitation.e2e-spec.ts`: accept once; expired → 410.

## 9. Acceptance criteria

- [ ] Sign-up/sign-in/sign-out/reset work through `/api/auth/*` with httpOnly cookies.
- [ ] Every non-public route is protected. A test enumerates registered routes and asserts each has permissions or `@Public()`.
- [ ] `/me` returns the resolved permissions used by the frontend.
- [ ] `ClinicalAccessService` is the single place that implements relationship checks.
- [ ] Swagger documents the cookie auth scheme.
- [ ] `docs/architecture/security-and-access-control.md` is updated if anything deviates.
