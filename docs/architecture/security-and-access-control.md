# Security and Access Control

Nanak Flow handles protected health information (PHI). The principle is: **deny by default, grant the minimum, and log every access.**

## Authentication

| Item             | Design                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| Provider         | Better Auth, hosted inside the NestJS API at `/api/auth/*`                                                         |
| Storage          | Prisma adapter (`User`, `Session`, `Account`, `Verification`)                                                      |
| Session          | httpOnly, `secure` (in production), `sameSite=lax` cookie; server-side session records                             |
| Methods (MVP)    | Email + password; email verification; password reset via Resend                                                    |
| Passwords        | Hashed by Better Auth. Never logged or returned                                                                    |
| Hardening        | Rate-limit sign-in and reset endpoints; lock the account after repeated failures; staff 2FA is a planned extension |
| Staff accounts   | Created by admins (invite plus password-set email). No public staff sign-up                                        |
| Patient accounts | Linked to an existing `Patient` record by reception (invite), never self-linked                                    |

## Authorisation — three layers

Every protected operation must pass all three layers.

```mermaid
flowchart TD
  R[Request] --> A{Authenticated?}
  A -- no --> X1[401]
  A -- yes --> P{1. Role grants permission?}
  P -- no --> X2[403 FORBIDDEN]
  P -- yes --> H{2. Resource.hospitalId == membership.hospitalId?}
  H -- no --> X3[404 NOT_FOUND]
  H -- yes --> C{3. Clinical data?}
  C -- no --> OK[Allow + audit]
  C -- yes --> CT{On care team / active encounter / assigned ward / own record?}
  CT -- yes --> OK
  CT -- no --> BG{Break-glass with reason?}
  BG -- yes --> OK2[Allow + audit BREAK_GLASS + flag for review]
  BG -- no --> X4[403 CARE_RELATIONSHIP_REQUIRED]
```

### 1. RBAC

Permissions are `resource:action` strings. Roles map to permissions in `@nanak-flow/shared`, the single source of truth for both apps. The API enforces permissions; the web only uses them to hide UI.

| Permission (examples)         | SUPER_ADMIN | HOSPITAL_ADMIN | RECEPTIONIST | DOCTOR | NURSE | LAB_TECHNICIAN | PHARMACIST | BILLING_OFFICER | PATIENT        |
| ----------------------------- | ----------- | -------------- | ------------ | ------ | ----- | -------------- | ---------- | --------------- | -------------- |
| `hospital:manage`             | ✓           |                |              |        |       |                |            |                 |                |
| `user:manage`                 | ✓           | ✓              |              |        |       |                |            |                 |                |
| `patient:create`              |             |                | ✓            |        |       |                |            |                 |                |
| `patient:read` (demographics) |             | ✓              | ✓            | ✓      | ✓     | ✓              | ✓          | ✓               | own            |
| `patient:update`              |             |                | ✓            |        |       |                |            |                 | own (limited)  |
| `patient_qr:issue`            |             |                | ✓            |        |       |                |            |                 |                |
| `medical_record:read`         |             |                |              | ✓      | ✓     |                |            |                 | own            |
| `medical_record:write`        |             |                |              | ✓      |       |                |            |                 |                |
| `vital_sign:write`            |             |                |              | ✓      | ✓     |                |            |                 |                |
| `appointment:manage`          |             |                | ✓            | ✓      |       |                |            |                 | own (request)  |
| `lab_order:create`            |             |                |              | ✓      |       |                |            |                 |                |
| `lab_result:write`            |             |                |              |        |       | ✓              |            |                 |                |
| `lab_result:read`             |             |                |              | ✓      | ✓     | ✓              |            |                 | own (verified) |
| `prescription:create`         |             |                |              | ✓      |       |                |            |                 |                |
| `prescription:dispense`       |             |                |              |        |       |                | ✓          |                 |                |
| `medication_admin:write`      |             |                |              |        | ✓     |                |            |                 |                |
| `invoice:create`              |             |                |              |        |       |                |            | ✓               |                |
| `payment:record`              |             |                |              |        |       |                |            | ✓               |                |
| `audit_log:read`              | ✓           | ✓              |              |        |       |                |            |                 |                |

"own" means the PATIENT role holds a separate `*_self` permission rather than the staff permission: `patient:read_self`, `patient:update_self`, `medical_record:read_self`, `lab_result:read_self`, `prescription:read_self`, `appointment:read_self`, `appointment:request_self` and `invoice:read_self`. A `*_self` permission only ever applies to the patient record linked to the signed-in account. Never grant a staff permission such as `patient:read` to `PATIENT`.

The authoritative list lives in `packages/shared/src/permissions.ts`. Update this table whenever the code changes.

### 2. Hospital scope

- `hospitalId` is **always** taken from the authenticated user's active `StaffMembership`, never from the request body, query or headers.
- Every query on a tenant table includes `where: { hospitalId }`.
- A resource that belongs to another hospital returns **404**, not 403, so its existence is never revealed.
- `SUPER_ADMIN` operates at platform level (hospital management only). It has no implicit access to clinical data.

### 3. Clinical relationship

Full clinical data (notes, diagnoses, results, prescriptions, vitals) is visible to a clinician only when at least one of these holds:

- They have an active `CareTeamAssignment` for the patient.
- They are the attending clinician on an open `Encounter`, or the patient has an appointment with them today.
- (Nurses) The patient is admitted to a ward they are assigned to.

Other staff roles see only what their function needs: the lab sees the order and minimal patient identifiers, pharmacy sees prescriptions and allergies, billing sees billable items and no clinical narrative.

**Break-glass (emergency access)**

- The clinician explicitly requests access with a mandatory free-text reason.
- Access is granted for a limited window (default 60 minutes) to that patient only.
- It writes an audit event `BREAK_GLASS` and creates a review item for hospital admins.
- The UI shows a persistent banner while break-glass access is active.

### Patients

- A `PATIENT` can see only the `Patient` record linked to their `userId`.
- Lab results are visible to the patient only once verified.
- Patients can never see internal staff notes marked `INTERNAL`.

## Patient QR codes

| Rule                 | Detail                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payload              | `nanakflow:p:<token>`, where the token is ≥128 bits from a CSPRNG, base64url-encoded                                                                                                        |
| Contents             | **Never** a name, MRN, date of birth, diagnosis or any other PHI                                                                                                                            |
| Storage              | Only `sha256(token)` is stored (`PatientQrToken.tokenHash`)                                                                                                                                 |
| Resolution           | `POST /api/v1/patient-identity/resolve` (authenticated); applies permission and hospital-scope checks; writes an audit event `QR_SCAN`; returns data according to the scanner's permissions |
| Lifecycle            | One active token per patient; reissue revokes the previous token; tokens can be revoked if a card is lost                                                                                   |
| Unauthenticated scan | Returns nothing useful; an opaque token is meaningless without a session                                                                                                                    |

## Audit logging

- `AuditLog` is append-only: the application never updates or deletes rows. In production, revoke `UPDATE`/`DELETE` on that table from the app's database role.
- **Logged:** every PHI read and write, login success and failure, logout, permission denial on PHI, QR scan, break-glass, record export or download, user and role changes.
- **Fields:** actor, hospital, action, resource type and ID, patient ID, IP, user agent, metadata (no PHI values, only IDs and field names).
- Admins review logs in the Admin portal (`audit_log:read`).

## Data protection

| Area         | Rule                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| Transport    | HTTPS everywhere in production; HSTS; secure cookies                                                      |
| At rest      | Managed Postgres with encryption at rest; encrypted backups                                               |
| Documents    | Private bucket; short-lived signed URLs (≤ 5 minutes) issued after an access check; downloads are audited |
| Email        | Never include diagnoses, results or clinical details; only "log in to view" links                         |
| Logs         | Never log PHI, passwords, tokens or session IDs. Use structured logs with request IDs                     |
| Errors       | No stack traces or internal details in production responses                                               |
| Deletion     | Clinical data is soft-deleted and amended, never hard-deleted                                             |
| Secrets      | Environment variables only; `.env` files are git-ignored; `.env.example` contains placeholders            |
| CORS         | Explicit origins from `CORS_ORIGINS`; credentials enabled only for those                                  |
| Headers      | Helmet (or equivalent) security headers on the API; Next.js security headers on the web                   |
| Input        | Zod validation on every input; Prisma only (no string-built SQL)                                          |
| Dependencies | Keep up to date; review new packages before adding them                                                   |

## Compliance note

Healthcare data is regulated in most jurisdictions (for example HIPAA in the US, GDPR in the EU/UK, and national health-data laws elsewhere). This architecture supports common requirements: access control, audit trails, encryption and data minimisation. It does **not** by itself make a deployment compliant. Consult the applicable local regulations and qualified advisers before handling real patient data.
