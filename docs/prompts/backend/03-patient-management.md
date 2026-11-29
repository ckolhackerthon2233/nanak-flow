# Backend 03 — Patient Management

## 1. Goal

Implement the central patient registry: registration, demographics, search, emergency contacts, allergies, and duplicate detection. Every portal reads patient identity from this module.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`
- `docs/architecture/security-and-access-control.md`
- Prompts `01`, `02`

## 3. Scope

**In**: the Patient CRUD (soft-delete only), MRN generation, search, duplicate detection, merge request (flag only), emergency contacts, allergies, and linking a patient user account.
**Out**: QR identity (04), clinical records (05), and documents upload (05/storage).

## 4. Data model

```prisma
model Patient {
  id              String    @id @default(uuid())
  hospitalId      String
  mrn             String                       // medical record number
  userId          String?   @unique            // patient portal account
  firstName       String
  middleName      String?
  lastName        String
  dateOfBirth     DateTime  @db.Date
  sex             Sex
  gender          String?
  phone           String?
  email           String?
  addressLine1    String?
  addressLine2    String?
  city            String?
  region          String?
  postalCode      String?
  country         String?
  nationalId      String?                      // encrypted at rest (see below)
  bloodGroup      BloodGroup?
  preferredLanguage String?
  status          PatientStatus @default(ACTIVE)
  deceasedAt      DateTime? @db.Timestamptz
  mergedIntoId    String?
  createdById     String
  createdAt       DateTime  @default(now()) @db.Timestamptz
  updatedAt       DateTime  @updatedAt @db.Timestamptz
  deletedAt       DateTime? @db.Timestamptz
  @@unique([hospitalId, mrn])
  @@index([hospitalId, lastName, firstName])
  @@index([hospitalId, dateOfBirth])
  @@index([hospitalId, phone])
}
enum Sex { MALE FEMALE INTERSEX UNKNOWN }
enum BloodGroup { A_POS A_NEG B_POS B_NEG AB_POS AB_NEG O_POS O_NEG UNKNOWN }
enum PatientStatus { ACTIVE INACTIVE DECEASED MERGED }

model EmergencyContact {
  id           String  @id @default(uuid())
  hospitalId   String
  patientId    String
  name         String
  relationship String
  phone        String
  email        String?
  isPrimary    Boolean @default(false)
  // timestamps, deletedAt
  @@index([hospitalId, patientId])
}

model Allergy {
  id          String          @id @default(uuid())
  hospitalId  String
  patientId   String
  substance   String
  medicationId String?        // link when the allergen is a catalogue drug (08)
  reaction    String?
  severity    AllergySeverity
  status      AllergyStatus   @default(ACTIVE)
  recordedById String
  // timestamps, deletedAt
  @@index([hospitalId, patientId])
}
enum AllergySeverity { MILD MODERATE SEVERE LIFE_THREATENING }
enum AllergyStatus { ACTIVE INACTIVE ENTERED_IN_ERROR }

model MrnSequence {
  hospitalId String @id
  nextValue  Int    @default(1)
}
```

Add `pg_trgm` (migration `CREATE EXTENSION IF NOT EXISTS pg_trgm`) and a GIN trigram index on `lower(firstName || ' ' || lastName)` for fuzzy search. Encrypt `nationalId` at the application layer (AES-256-GCM, key `FIELD_ENCRYPTION_KEY`; add it to `.env.example` and `docs/deployment/environment-variables.md`). Store a separate `nationalIdHash` (HMAC) for exact-match lookups.

## 5. API endpoints

| Method       | Path                                                 | Permission                        | Description                                    |
| ------------ | ---------------------------------------------------- | --------------------------------- | ---------------------------------------------- |
| POST         | `/api/v1/patients`                                   | `patient:create`                  | Register; returns patient + duplicate warnings |
| GET          | `/api/v1/patients`                                   | `patient:read`                    | Search `?q=&dob=&phone=&mrn=&cursor=&limit=`   |
| GET          | `/api/v1/patients/:id`                               | `patient:read`                    | Demographics (+ allergies summary if clinical) |
| PATCH        | `/api/v1/patients/:id`                               | `patient:update`                  | Update demographics                            |
| POST         | `/api/v1/patients/duplicates/check`                  | `patient:create`                  | Pre-registration duplicate check               |
| POST         | `/api/v1/patients/:id/merge-requests`                | `patient:update`                  | Flag a suspected duplicate for admin review    |
| GET/POST     | `/api/v1/patients/:id/emergency-contacts`            | `patient:read` / `patient:update` | List/add                                       |
| PATCH/DELETE | `/api/v1/patients/:id/emergency-contacts/:contactId` | `patient:update`                  | Update/soft-delete                             |
| GET/POST     | `/api/v1/patients/:id/allergies`                     | `allergy:read` / `allergy:create` | List/record                                    |
| PATCH        | `/api/v1/patients/:id/allergies/:allergyId`          | `allergy:update`                  | Change status (incl. `ENTERED_IN_ERROR`)       |
| GET          | `/api/v1/me/patient`                                 | `PATIENT` role                    | Own demographics                               |
| GET          | `/api/v1/patients/me`                                | `patient:read_self`               | Own profile + `complete` flag (audited)        |
| PATCH        | `/api/v1/patients/me`                                | `patient:update_self`             | Patient keys in phone, address, emergency contact, insurance (`updateMyProfileSchema`, audited) |

The patient portal shows the check-in QR (`qr:display_self`) only once `isProfileComplete` (from `@nanak-flow/shared`) is true: phone, address and an emergency contact are saved. The QR still holds only the opaque API-issued token; doctors and pharmacists (`patient_qr:scan`) scan it at `/scan`.

## 6. Business rules & access control

- Generate the MRN inside a transaction with `SELECT … FOR UPDATE` on `MrnSequence`. Format: `<HOSPITALCODE>-<YYYY>-<6-digit zero-padded>`. It's immutable once assigned.
- Duplicate detection on create flags candidates with the same DOB + trigram name similarity ≥ 0.6, or the same phone, or the same `nationalIdHash`. Registration still succeeds if the user passes `confirmNotDuplicate: true`. Without it, return 409 with candidates (show only minimal fields: name, DOB, MRN).
- Search returns minimal fields (id, MRN, name, DOB, sex, phone last 4). Search results don't require a clinical relationship, but **opening** a record runs `ClinicalAccessService` for clinical roles. Reception gets demographics only.
- `RECEPTIONIST` cannot read allergies beyond a boolean `hasSevereAllergy` flag.
- Never hard-delete. `DELETE` sets `deletedAt`. Allergies are corrected via `ENTERED_IN_ERROR`, never removed.
- Marking a patient `DECEASED` requires `deceasedAt` and the `patient:update_status` permission (doctor/admin). It cancels future appointments (via event, handled in 06).
- Phone numbers are stored in E.164 format and emails lower-cased. Validate with shared Zod schemas in `@nanak-flow/shared` (`patientCreateSchema`, `patientUpdateSchema`).
- Merge itself is out of MVP scope. Only flag it and notify admins.

## 7. Audit & notifications

- Audit every read of a full record (`patient.viewed`), plus `patient.created`, `patient.updated` (with changed field names, not values), `allergy.recorded`, `allergy.status_changed`, `patient.merge_requested`.
- Email: `patient-registration-welcome` if an email is provided (contains MRN and hospital name only, no clinical data).
- Realtime: `patient.registered` to the `hospital:<id>:reception` room.

## 8. Tests required

- `mrn.service.spec.ts`: sequential, concurrent creates never collide (run 20 in parallel).
- `duplicate-detection.spec.ts`: same DOB + similar name flagged; different DOB not flagged; `confirmNotDuplicate` bypasses.
- `patients.e2e-spec.ts`: create → 201; invalid phone → 400; cross-hospital GET → 404; receptionist GET hides allergy detail; unrelated doctor GET → 403; care-team doctor GET → 200 + audit row.
- `allergy.e2e-spec.ts`: entered-in-error keeps the row; patient can read own allergies.

## 9. Acceptance criteria

- [ ] MRN unique per hospital under concurrency.
- [ ] Fuzzy search works and is indexed (check `EXPLAIN` uses the trigram index).
- [ ] No endpoint returns patients from another hospital.
- [ ] `nationalId` is never returned in plaintext to roles other than reception/admin, and is never logged.
- [ ] Shared Zod schemas are exported from `@nanak-flow/shared` for the frontend to reuse.
