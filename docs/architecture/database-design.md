# Database Design

PostgreSQL, managed with Prisma. Schema: `apps/api/prisma/schema.prisma`. Models are added incrementally by the backend prompts; this document is the target design.

## Conventions

| Rule         | Detail                                                                                                                                    |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| IDs          | `String @id @default(uuid())` (validated with `idSchema` from `@nanak-flow/shared`)                                                       |
| Timestamps   | `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt` on every table                                                      |
| Naming       | Prisma models in PascalCase; mapped to `snake_case` tables/columns with `@@map` / `@map`                                                  |
| Tenancy      | Every tenant-owned table has `hospitalId` plus an index on it. All queries filter by it                                                   |
| Soft delete  | Clinical tables have `deletedAt DateTime?`. Medical records are **never hard-deleted**                                                    |
| Amendments   | Clinical notes and results are corrected by creating a new version that links to the previous one (`amendsId`), never by editing in place |
| Money        | `Decimal @db.Decimal(12, 2)` plus a `currency` code on invoices                                                                           |
| Time         | `DateTime` stored in UTC (`timestamptz`)                                                                                                  |
| Enums        | Prisma enums for closed sets (roles, statuses, encounter types)                                                                           |
| Foreign keys | Explicit `onDelete`; default `Restrict` for clinical data                                                                                 |

## Entity groups

| Group               | Entities                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------ |
| Organisation        | `Hospital`, `Department`, `Ward`, `Bed`                                                    |
| Identity and auth   | `User`, `Session`, `Account`, `Verification` (Better Auth), `StaffMembership`              |
| Patient             | `Patient`, `PatientQrToken`, `EmergencyContact`, `Allergy`                                 |
| Care delivery       | `Encounter`, `Appointment`, `CareTeamAssignment`, `ClinicalNote`, `Diagnosis`, `VitalSign` |
| Inpatient / nursing | `Admission`, `NursingNote`, `MedicationAdministration`                                     |
| Laboratory          | `LabTest` (catalog), `LabOrder`, `LabResult`                                               |
| Pharmacy            | `Medication` (inventory), `Prescription`, `PrescriptionItem`, `Dispense`                   |
| Billing             | `Invoice`, `InvoiceItem`, `Payment`                                                        |
| Platform            | `Document`, `Notification`, `AuditLog`                                                     |

## Key entities

| Entity                                           | Important fields                                                                                                                                                                           | Notes                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `Hospital`                                       | `name`, `code` (unique), `timezone`, `address`                                                                                                                                             | Tenant root                                                                                                       |
| `StaffMembership`                                | `userId`, `hospitalId`, `role`, `departmentId?`, `active`                                                                                                                                  | Links a user to a hospital and role. Unique on (`userId`, `hospitalId`). Source of `hospitalId` for every request |
| `Patient`                                        | `hospitalId`, `mrn`, `firstName`, `lastName`, `dateOfBirth`, `sex`, `phone?`, `email?`, `address?`, `bloodGroup?`, `userId?`                                                               | MRN unique per hospital: `@@unique([hospitalId, mrn])`. `userId` links to a portal login                          |
| `PatientQrToken`                                 | `patientId`, `hospitalId`, `tokenHash` (unique), `issuedById`, `revokedAt?`, `lastUsedAt?`                                                                                                 | Stores the SHA-256 of the token only. One active token per patient                                                |
| `Encounter`                                      | `hospitalId`, `patientId`, `type` (OUTPATIENT/INPATIENT/EMERGENCY), `status` (PLANNED/CHECKED_IN/IN_PROGRESS/COMPLETED/CANCELLED), `departmentId`, `attendingId?`, `startedAt`, `endedAt?` | Central unit of care; notes, orders and invoices hang off it                                                      |
| `Appointment`                                    | `hospitalId`, `patientId`, `doctorId`, `departmentId`, `scheduledAt`, `durationMin`, `status`, `encounterId?`                                                                              | Becomes an encounter at check-in                                                                                  |
| `CareTeamAssignment`                             | `hospitalId`, `patientId`, `staffId`, `role`, `startsAt`, `endsAt?`                                                                                                                        | Basis for the clinical-relationship check                                                                         |
| `ClinicalNote`                                   | `encounterId`, `authorId`, `type`, `body`, `amendsId?`, `signedAt?`                                                                                                                        | Immutable once signed; amended by a new version                                                                   |
| `Admission`                                      | `encounterId`, `wardId`, `bedId`, `admittedAt`, `dischargedAt?`                                                                                                                            | Bed occupancy                                                                                                     |
| `LabOrder` / `LabResult`                         | order: `encounterId`, `labTestId`, `status`, `priority`; result: `value`, `unit`, `referenceRange`, `flag`, `verifiedById?`                                                                | Results visible to the patient only once verified                                                                 |
| `Prescription` / `PrescriptionItem` / `Dispense` | prescriber, items (medication, dose, frequency, duration), dispenses decrement `Medication.stock`                                                                                          | Dispense runs in a transaction                                                                                    |
| `Invoice` / `InvoiceItem` / `Payment`            | `number` unique per hospital, `status`, `total`, `currency`                                                                                                                                | Totals computed server-side                                                                                       |
| `Document`                                       | `hospitalId`, `patientId`, `storageKey`, `mimeType`, `size`, `category`, `uploadedById`                                                                                                    | File lives in Supabase Storage; only the key is stored here                                                       |
| `AuditLog`                                       | `actorId?`, `hospitalId?`, `action`, `resourceType`, `resourceId?`, `patientId?`, `ip?`, `userAgent?`, `metadata Json?`, `createdAt`                                                       | Append-only. No `updatedAt`, no update or delete                                                                  |

## Relationship diagram (core)

```mermaid
erDiagram
  Hospital ||--o{ Department : has
  Hospital ||--o{ Ward : has
  Ward ||--o{ Bed : has
  Hospital ||--o{ StaffMembership : employs
  User ||--o{ StaffMembership : holds
  User |o--o| Patient : "portal login"
  Hospital ||--o{ Patient : registers
  Patient ||--o{ PatientQrToken : identified_by
  Patient ||--o{ EmergencyContact : has
  Patient ||--o{ Allergy : has
  Patient ||--o{ Encounter : has
  Patient ||--o{ Appointment : books
  Patient ||--o{ CareTeamAssignment : cared_by
  Encounter ||--o{ ClinicalNote : contains
  Encounter ||--o{ Diagnosis : contains
  Encounter ||--o{ VitalSign : records
  Encounter ||--o| Admission : may_have
  Admission }o--|| Bed : occupies
  Encounter ||--o{ LabOrder : orders
  LabOrder ||--o| LabResult : produces
  LabTest ||--o{ LabOrder : catalog
  Encounter ||--o{ Prescription : issues
  Prescription ||--o{ PrescriptionItem : lists
  PrescriptionItem ||--o{ Dispense : fulfilled_by
  Medication ||--o{ PrescriptionItem : references
  Encounter ||--o{ Invoice : billed_by
  Invoice ||--o{ InvoiceItem : lists
  Invoice ||--o{ Payment : paid_by
  Patient ||--o{ Document : owns
```

## Indexing

- `hospitalId` on every tenant table, usually as the leading column of a composite index (`[hospitalId, createdAt]`, `[hospitalId, status]`).
- Every foreign key column.
- Patient search on `[hospitalId, lastName, firstName]`, `[hospitalId, phone]` and `[hospitalId, mrn]` (unique).
- `AuditLog`: `[hospitalId, createdAt]`, `[patientId, createdAt]` and `[actorId, createdAt]`.
- `PatientQrToken.tokenHash` unique.

## Multi-hospital strategy

| Stage     | Approach                                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| MVP       | Single database; `hospitalId` column on every tenant table; services always filter by the membership's hospital; seed one hospital |
| Hardening | Add a Prisma client extension that automatically injects a `hospitalId` filter; optionally Postgres row-level security             |
| Future    | Cross-hospital patient linking via a separate `PatientIdentityLink` table with explicit consent. **Not built in the MVP**          |

## Migrations and seed

- Create a migration in development with `pnpm db:migrate`. In production, run `prisma migrate deploy` on release.
- Never edit a migration that has already been applied. Write a new one.
- Make destructive changes in steps: add → backfill → switch → drop.
- The seed (`pnpm db:seed`) creates one hospital, departments, wards and beds, and one user per role with a development-only password. It contains **no real patient data**.
