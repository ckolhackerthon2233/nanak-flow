# Backend 12 — Audit Logging

## 1. Goal

Provide a tamper-evident, append-only audit trail of every access to and change of protected health information (PHI), plus security events, queryable by administrators and compliance staff.

> Implement this **early** (right after 02) if possible. Earlier prompts reference `AuditService`, so build a minimal version first and complete it here.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md` (audit section)
- `docs/architecture/database-design.md`
- Prompt `02`

## 3. Scope

**In**: the `AuditLog` model, `AuditService`, `@Audit()` decorator/interceptor for routine cases, explicit calls for complex cases, hash chaining for tamper evidence, DB-level append-only enforcement, the admin query API, patient "who viewed my record" (access report), export, and retention notes.
**Out**: SIEM forwarding (leave an `AuditSink` interface), WORM storage archiving (document as a deployment option).

## 4. Data model

```prisma
model AuditLog {
  id           BigInt      @id @default(autoincrement())
  hospitalId   String?
  occurredAt   DateTime    @default(now()) @db.Timestamptz
  actorUserId  String?                    // null for system jobs
  actorRoles   Role[]
  actorType    AuditActorType @default(USER)
  action       String                     // "patient.viewed", "lab_result.verified"
  outcome      AuditOutcome   @default(SUCCESS)
  resourceType String?                    // "Patient", "LabResult"
  resourceId   String?
  patientId    String?                    // denormalised for patient access reports
  breakGlass   Boolean     @default(false)
  requestId    String?
  ipAddress    String?
  userAgent    String?
  metadata     Json?                      // changed field NAMES, reason codes; never PHI values
  prevHash     String?
  hash         String                     // sha256(prevHash + canonical(row))
  @@index([hospitalId, occurredAt])
  @@index([hospitalId, patientId, occurredAt])
  @@index([hospitalId, actorUserId, occurredAt])
  @@index([hospitalId, action, occurredAt])
}
enum AuditActorType { USER SYSTEM PATIENT }
enum AuditOutcome { SUCCESS DENIED FAILURE }
```

**Append-only at DB level** (raw SQL migration): `REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM <app_role>;` plus a trigger that raises an exception on `UPDATE`/`DELETE`. Document in `docs/deployment/deployment-guide.md` that the app DB role must not own the table in production.

## 5. API endpoints

| Method | Path                                 | Permission     | Description                                                                        |
| ------ | ------------------------------------ | -------------- | ---------------------------------------------------------------------------------- |
| GET    | `/api/v1/audit-logs`                 | `audit:read`   | Filter `?actorUserId&patientId&action&outcome&from&to&cursor`                      |
| GET    | `/api/v1/audit-logs/verify`          | `audit:verify` | Verify the hash chain over a range → `{ valid, brokenAtId? }`                      |
| GET    | `/api/v1/audit-logs/export`          | `audit:export` | CSV stream for a date range (export itself audited)                                |
| GET    | `/api/v1/patients/:id/access-report` | `audit:read`   | Who accessed this patient, when, and why                                           |
| GET    | `/api/v1/me/access-report`           | `PATIENT`      | Own record access history (staff name + role + department + time; no internal IDs) |

## 6. Business rules

- **What must be audited** (minimum): every PHI read of a full record/timeline/notes/results/documents, every PHI create/update/status change, login success/failure, logout, password reset, permission/role changes, break-glass grant and every access under it, QR scans (success and failure), access denials (`outcome=DENIED`) on PHI endpoints, exports, and audit log queries themselves (`audit.viewed`).
- **Never** store PHI values in `metadata`: only field names (`changedFields: ["phone","address"]`), reason codes, and IDs. Unit-test this.
- `AuditService.record(ctx, event)` is called **in the same transaction** as the change for writes (the audit must not exist without the change, and vice versa). Reads are recorded after the successful response (best effort, but a failure must log an error and increment a metric; it must not silently drop).
- Hash chain: per hospital, serialise inserts with `pg_advisory_xact_lock(hashtext(hospitalId))`, compute `hash = sha256(prevHash || canonicalJSON(fields))`. Verification recomputes the chain.
- `@Audit('patient.viewed', { resource: 'Patient', idParam: 'id' })` decorator + interceptor handles simple read/write endpoints. Services call `AuditService` directly for multi-resource operations.
- Patient access report hides SYSTEM entries and other patients. It shows break-glass entries clearly with the stated reason category (not the free text if it contains other PHI; store a `reasonCategory` enum too).
- Retention: keep at least the regulatory minimum (configurable `AUDIT_RETENTION_YEARS`, default 7). No deletion endpoint exists. Archival is a documented ops procedure.
- Only `HOSPITAL_ADMIN` (own hospital) and `SUPER_ADMIN` hold `audit:*` by default. A compliance-officer role can be added later.

## 7. Audit & notifications

- Meta-audit: `audit.viewed`, `audit.exported`, `audit.verified`.
- Realtime: an `audit.suspicious` alert to admins when one user gets > 20 DENIED outcomes in 10 minutes, or views > 50 distinct patients in an hour (configurable thresholds).

## 8. Tests required

- `audit-service.spec.ts`: hash chain links; canonical JSON is stable regardless of key order.
- `audit-append-only.e2e-spec.ts`: raw `UPDATE`/`DELETE` on `audit_logs` throws.
- `audit-transactional.e2e-spec.ts`: a failed write rolls back its audit row; a successful write has exactly one.
- `audit-coverage.e2e-spec.ts`: for a list of PHI endpoints, calling each produces the expected `action`. A denied call produces `outcome=DENIED`.
- `audit-no-phi.spec.ts`: metadata for `patient.updated` contains field names, not values.
- `access-report.e2e-spec.ts`: a patient sees their own report only; break-glass is visible.
- `audit-verify.e2e-spec.ts`: tampering (via superuser in test) is detected at the right ID.

## 9. Acceptance criteria

- [ ] Every PHI endpoint is audited (coverage test enforced in CI).
- [ ] Append-only enforced by DB privileges + trigger, not just code.
- [ ] Hash chain verification endpoint works.
- [ ] Patients can see who accessed their record.
- [ ] `security-and-access-control.md` lists the audited action catalogue (keep it in sync).
