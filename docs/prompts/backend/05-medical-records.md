# Backend 05 — Medical Records

## 1. Goal

Implement the clinical record: notes, diagnoses, vital signs, care team assignments, and documents. All of it is immutable-by-amendment, scoped to encounters, and protected by clinical-relationship access.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`
- `docs/architecture/security-and-access-control.md`
- Prompts `02`, `03`, and `06` (Encounter model, which can be built alongside: create the `Encounter` model in 06 first if it's missing)

## 3. Scope

**In**: `ClinicalNote` (with amendments), `Diagnosis` (ICD-10 coded), `VitalSign`, `CareTeamAssignment`, `Document` metadata + Supabase signed-URL upload/download, and the patient timeline (aggregated read).
**Out**: lab (07), prescriptions (08), nursing notes/MAR (09), and the full ICD-10 catalogue import (seed a small subset and leave an import script stub).

## 4. Data model

```prisma
model CareTeamAssignment {
  id          String       @id @default(uuid())
  hospitalId  String
  patientId   String
  userId      String
  role        CareTeamRole
  startedAt   DateTime     @default(now()) @db.Timestamptz
  endedAt     DateTime?    @db.Timestamptz
  assignedById String
  @@index([hospitalId, patientId, endedAt])
  @@index([hospitalId, userId, endedAt])
}
enum CareTeamRole { ATTENDING CONSULTING NURSE_PRIMARY OTHER }

model ClinicalNote {
  id           String     @id @default(uuid())
  hospitalId   String
  patientId    String
  encounterId  String
  authorId     String
  type         NoteType
  title        String?
  body         String                       // markdown/plain; no HTML
  status       NoteStatus @default(DRAFT)
  signedAt     DateTime?  @db.Timestamptz
  amendsNoteId String?                      // points to the note it corrects
  amendmentReason String?
  createdAt    DateTime   @default(now()) @db.Timestamptz
  updatedAt    DateTime   @updatedAt @db.Timestamptz
  deletedAt    DateTime?  @db.Timestamptz   // only drafts may be soft-deleted
  @@index([hospitalId, patientId, createdAt])
  @@index([encounterId])
}
enum NoteType { PROGRESS HISTORY_AND_PHYSICAL CONSULTATION PROCEDURE DISCHARGE_SUMMARY OTHER }
enum NoteStatus { DRAFT SIGNED AMENDED ENTERED_IN_ERROR }

model Diagnosis {
  id          String          @id @default(uuid())
  hospitalId  String
  patientId   String
  encounterId String
  code        String                        // ICD-10, e.g. "J18.9"
  description String
  type        DiagnosisType   @default(WORKING)
  status      DiagnosisStatus @default(ACTIVE)
  onsetDate   DateTime?       @db.Date
  recordedById String
  // timestamps
  @@index([hospitalId, patientId, status])
}
enum DiagnosisType { WORKING PRIMARY SECONDARY DIFFERENTIAL }
enum DiagnosisStatus { ACTIVE RESOLVED ENTERED_IN_ERROR }

model VitalSign {
  id            String   @id @default(uuid())
  hospitalId    String
  patientId     String
  encounterId   String?
  recordedById  String
  recordedAt    DateTime @db.Timestamptz
  systolic      Int?
  diastolic     Int?
  heartRate     Int?
  respiratoryRate Int?
  temperatureC  Decimal? @db.Decimal(4,1)
  spo2          Int?
  weightKg      Decimal? @db.Decimal(5,2)
  heightCm      Decimal? @db.Decimal(5,1)
  painScore     Int?
  enteredInError Boolean @default(false)
  createdAt     DateTime @default(now()) @db.Timestamptz
  @@index([hospitalId, patientId, recordedAt])
}

model Document {
  id          String       @id @default(uuid())
  hospitalId  String
  patientId   String
  encounterId String?
  category    DocumentCategory
  fileName    String
  mimeType    String
  sizeBytes   Int
  storageKey  String       @unique          // <hospitalId>/<patientId>/<uuid>
  uploadedById String
  status      DocumentStatus @default(PENDING_UPLOAD)
  createdAt   DateTime     @default(now()) @db.Timestamptz
  deletedAt   DateTime?    @db.Timestamptz
  @@index([hospitalId, patientId])
}
enum DocumentCategory { REFERRAL CONSENT IMAGING LAB_EXTERNAL ID_DOCUMENT DISCHARGE OTHER }
enum DocumentStatus { PENDING_UPLOAD AVAILABLE QUARANTINED }
```

## 5. API endpoints

| Method   | Path                                               | Permission                            | Description                                                                              |
| -------- | -------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------- |
| GET      | `/api/v1/patients/:id/timeline`                    | `record:read`                         | Paginated chronological feed (notes, diagnoses, vitals, encounters, lab results summary) |
| GET/POST | `/api/v1/patients/:id/care-team`                   | `care_team:read` / `care_team:manage` | List/assign                                                                              |
| POST     | `/api/v1/patients/:id/care-team/:assignmentId/end` | `care_team:manage`                    | End assignment                                                                           |
| POST     | `/api/v1/encounters/:encounterId/notes`            | `note:create`                         | Create draft                                                                             |
| PATCH    | `/api/v1/notes/:noteId`                            | `note:update`                         | Edit **draft only**, author only                                                         |
| POST     | `/api/v1/notes/:noteId/sign`                       | `note:sign`                           | Sign (locks it)                                                                          |
| POST     | `/api/v1/notes/:noteId/amend`                      | `note:amend`                          | New note with `amendsNoteId`; original → `AMENDED`                                       |
| GET      | `/api/v1/patients/:id/notes`                       | `note:read`                           | List                                                                                     |
| GET/POST | `/api/v1/patients/:id/diagnoses`                   | `diagnosis:read` / `diagnosis:create` | List/record                                                                              |
| PATCH    | `/api/v1/diagnoses/:id`                            | `diagnosis:update`                    | Resolve / entered-in-error                                                               |
| GET/POST | `/api/v1/patients/:id/vitals`                      | `vitals:read` / `vitals:create`       | List (`?from&to`)/record                                                                 |
| POST     | `/api/v1/vitals/:id/entered-in-error`              | `vitals:update`                       | Mark erroneous                                                                           |
| POST     | `/api/v1/patients/:id/documents/upload-url`        | `document:create`                     | Returns signed upload URL + document id                                                  |
| POST     | `/api/v1/documents/:id/complete`                   | `document:create`                     | Verify object exists → `AVAILABLE`                                                       |
| GET      | `/api/v1/documents/:id/download-url`               | `document:read`                       | Short-lived (60 s) signed URL                                                            |
| GET      | `/api/v1/me/records`                               | `PATIENT`                             | Own signed notes (patient-visible types only), active diagnoses, vitals                  |

## 6. Business rules & access control

- Every read and write calls `ClinicalAccessService.assertCanAccessPatient`. Reception, billing, and pharmacy cannot read notes.
- A signed note is immutable. A correction is a new note (`amendsNoteId`, reason required); the original becomes `AMENDED` and stays readable.
- Notes must belong to an **open** encounter to be created. Signing is allowed up to 72 h after the encounter closes (configurable); after that only amendments.
- Validate vitals against physiological bounds (e.g. HR 20–300, SpO2 50–100, temp 30–45 °C). Out-of-range → 400. Abnormal-but-valid values are flagged in the response (`flags: ["TACHYCARDIA"]`). Share thresholds via `@nanak-flow/shared`.
- Documents: allowed MIME types are pdf, png, jpeg, and dicom (application/dicom); max 20 MB. The storage bucket is **private**. The upload URL expires in 5 min. Never return `storageKey` or public URLs. Strip EXIF on images where feasible (TODO note if deferred).
- The patient portal sees only notes of types `DISCHARGE_SUMMARY` and `CONSULTATION` that are signed, after a 24 h release delay (configurable), so clinicians can talk to the patient first.
- Timeline queries use cursor pagination and must not N+1. Fetch each source in a bounded query and merge.

## 7. Audit & notifications

- Audit: `record.viewed` (timeline/notes open), `note.created|signed|amended`, `diagnosis.recorded|updated`, `vitals.recorded|entered_in_error`, `document.uploaded|downloaded`, `care_team.assigned|ended`.
- Realtime: `vitals.recorded` with abnormal flags to the `hospital:<h>:ward:<id>` room if the patient is admitted.
- Email: none containing clinical content. Optionally a `new-record-available` email to the patient ("A new document is available in your portal"), with no detail.

## 8. Tests required

- `note-lifecycle.spec.ts`: draft editable by the author only; signed note edit → 409; amend creates a linked note and marks the original `AMENDED`.
- `vitals-validation.spec.ts`: bounds rejected; abnormal flags computed.
- `records-access.e2e-spec.ts`: unrelated doctor 403; receptionist 403 on notes; patient sees only released note types.
- `documents.e2e-spec.ts`: disallowed MIME → 400; download URL only after a permission check; cross-hospital → 404 (mock the storage client).
- `timeline.e2e-spec.ts`: ordering, pagination cursor stability.

## 9. Acceptance criteria

- [ ] No hard deletes on clinical tables (a test greps the services for `.delete(` on clinical models).
- [ ] The signed-note immutability rule is enforced in the service, not just the UI.
- [ ] Supabase storage is accessed only through a `StorageService` abstraction (mockable).
- [ ] Every PHI read writes an audit row.
