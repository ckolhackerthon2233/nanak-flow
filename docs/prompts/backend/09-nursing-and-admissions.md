# Backend 09 — Nursing and Admissions

## 1. Goal

Implement inpatient care: admission into a ward bed, transfers, the bed board, nursing notes, the medication administration record (MAR), and discharge with a discharge summary.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`
- `docs/architecture/security-and-access-control.md`
- Prompts `01` (Ward/Bed), `02`, `05`, `06`, `08`

## 3. Scope

**In**: `Admission`, bed assignment/transfer history, the bed board, `NursingNote`, `MedicationAdministration` (MAR generated from active prescription items), nursing tasks due list, discharge workflow, and ward/bed admin CRUD.
**Out**: nurse rostering, care plans/assessments beyond free text (extension note), and fluid balance charts (future).

## 4. Data model

```prisma
model Admission {
  id             String          @id @default(uuid())
  hospitalId     String
  patientId      String
  encounterId    String          @unique     // INPATIENT encounter
  admittingDoctorId String
  wardId         String
  bedId          String?
  status         AdmissionStatus @default(PENDING_BED)
  admittedAt     DateTime?       @db.Timestamptz
  reason         String
  expectedDischargeAt DateTime?  @db.Timestamptz
  dischargedAt   DateTime?       @db.Timestamptz
  dischargeDisposition DischargeDisposition?
  dischargeSummaryNoteId String?
  createdAt      DateTime        @default(now()) @db.Timestamptz
  updatedAt      DateTime        @updatedAt @db.Timestamptz
  bedHistory     BedAssignment[]
  @@index([hospitalId, status])
  @@index([hospitalId, wardId, status])
  @@index([hospitalId, patientId])
}
enum AdmissionStatus { PENDING_BED ADMITTED DISCHARGE_PLANNED DISCHARGED CANCELLED }
enum DischargeDisposition { HOME TRANSFER_OTHER_FACILITY AGAINST_MEDICAL_ADVICE DECEASED OTHER }

model BedAssignment {
  id          String    @id @default(uuid())
  hospitalId  String
  admissionId String
  bedId       String
  wardId      String
  startedAt   DateTime  @default(now()) @db.Timestamptz
  endedAt     DateTime? @db.Timestamptz
  reason      String?                       // transfer reason
  movedById   String
  @@index([bedId, endedAt])
}

model NursingNote {
  id          String   @id @default(uuid())
  hospitalId  String
  patientId   String
  admissionId String
  authorId    String
  shift       Shift
  body        String
  amendsId    String?
  enteredInError Boolean @default(false)
  createdAt   DateTime @default(now()) @db.Timestamptz
  @@index([hospitalId, admissionId, createdAt])
}
enum Shift { MORNING EVENING NIGHT }

model MedicationAdministration {
  id                 String    @id @default(uuid())
  hospitalId         String
  patientId          String
  admissionId        String
  prescriptionItemId String
  scheduledAt        DateTime  @db.Timestamptz
  status             MarStatus @default(DUE)
  administeredAt     DateTime? @db.Timestamptz
  administeredById   String?
  doseGiven          String?
  notGivenReason     String?   // REFUSED, NPO, UNAVAILABLE, HELD_BY_DOCTOR, PATIENT_ABSENT
  witnessId          String?   // required for controlled drugs
  createdAt          DateTime  @default(now()) @db.Timestamptz
  @@unique([prescriptionItemId, scheduledAt])
  @@index([hospitalId, admissionId, scheduledAt])
  @@index([hospitalId, status, scheduledAt])
}
enum MarStatus { DUE GIVEN NOT_GIVEN MISSED CANCELLED }
```

Add a partial unique index (raw SQL) so a bed has at most one open assignment: `UNIQUE (bed_id) WHERE ended_at IS NULL`.

## 5. API endpoints

| Method   | Path                                      | Permission                                  | Description                                                                |
| -------- | ----------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| CRUD     | `/api/v1/wards`, `/api/v1/wards/:id/beds` | `ward:manage` (write), `ward:read`          | Ward/bed admin                                                             |
| GET      | `/api/v1/bed-board`                       | `ward:read`                                 | All wards: beds with status + occupant (initials + MRN only)               |
| POST     | `/api/v1/admissions`                      | `admission:create`                          | Admit (doctor) from an encounter; creates an INPATIENT encounter if needed |
| POST     | `/api/v1/admissions/:id/assign-bed`       | `admission:manage_bed`                      | Assign a bed → `ADMITTED`                                                  |
| POST     | `/api/v1/admissions/:id/transfer`         | `admission:manage_bed`                      | Move to another bed/ward with a reason                                     |
| GET      | `/api/v1/admissions`                      | `admission:read`                            | Filter by ward/status                                                      |
| GET      | `/api/v1/admissions/:id`                  | `admission:read`                            | Detail                                                                     |
| POST     | `/api/v1/admissions/:id/plan-discharge`   | `admission:discharge`                       | → `DISCHARGE_PLANNED`                                                      |
| POST     | `/api/v1/admissions/:id/discharge`        | `admission:discharge`                       | Requires a signed DISCHARGE_SUMMARY note                                   |
| GET/POST | `/api/v1/admissions/:id/nursing-notes`    | `nursing_note:read` / `nursing_note:create` | List/add                                                                   |
| GET      | `/api/v1/admissions/:id/mar`              | `mar:read`                                  | MAR grid `?from&to`                                                        |
| POST     | `/api/v1/mar/:id/administer`              | `mar:administer`                            | Record given / not given                                                   |
| GET      | `/api/v1/nursing/due`                     | `mar:administer`                            | Doses due ±60 min for the nurse's assigned wards                           |

## 6. Business rules & access control

- Only a doctor with a clinical relationship can admit. The encounter type becomes INPATIENT, and the attending care team assignment persists for the whole admission.
- Bed assignment runs in a transaction: the bed must be `AVAILABLE` and in the target ward. Set the bed to `OCCUPIED`, open a `BedAssignment`, and close the previous one, setting the old bed to `CLEANING`. Concurrent assignment of one bed → one wins, the other gets 409.
- Housekeeping sets `CLEANING → AVAILABLE` (`bed:update_status`).
- Nurses access patients currently admitted to wards in their `StaffMembership.wardIds`. Access ends at discharge plus a 24 h grace period for documentation.
- MAR generation: when an admitted patient has a prescription item (non-PRN), generate `DUE` rows for the next 48 h from `frequency` (BID = 09:00/21:00, TID = 08:00/14:00/22:00, QID, Q6H, Q8H, OD = 09:00, in hospital time). A job runs hourly to extend the window, and rows are cancelled when the item is cancelled. PRN: administrations are recorded ad hoc without scheduled rows.
- `DUE` rows more than 2 h overdue → `MISSED` (job) plus a realtime alert to the ward.
- Administering a controlled drug requires `witnessId` (a different nurse). Recording `NOT_GIVEN` requires a reason.
- MAR administration does **not** decrement pharmacy stock (ward stock is dispensed in bulk via 08). Note this in the docs.
- Discharge requires a signed `DISCHARGE_SUMMARY` note, no `DUE` MAR rows (cancelled automatically on discharge), and a disposition. On discharge, close the bed assignment (bed → `CLEANING`), close the encounter, end ward-nurse access after the grace period, and emit `admission.discharged` (QR wristband revoke in 04; billing finalise in 10).
- `DECEASED` disposition triggers the patient status update in 03.
- Nursing notes: append-only. Corrections use `amendsId` or `enteredInError`.

## 7. Audit & notifications

- Audit: `admission.created|bed_assigned|transferred|discharge_planned|discharged`, `nursing_note.created`, `mar.administered|not_given|missed`.
- Realtime: `bed_board.updated` → `hospital:<id>:beds`; `mar.due`/`mar.missed` → `hospital:<h>:ward:<id>`; `admission.created` → `hospital:<h>:ward:<id>`.
- Email: `discharge-instructions-available` to the patient (portal link only, no clinical content).

## 8. Tests required

- `bed-assignment.e2e-spec.ts`: occupied bed → 409; concurrent assign → one success; transfer frees the old bed to CLEANING.
- `mar-generation.spec.ts`: BID/TID/Q8H produce correct local times across DST; cancelling an item cancels future DUE rows; PRN produces none.
- `mar-administer.e2e-spec.ts`: controlled without a witness → 400; not-given without a reason → 400; nurse outside the ward → 403.
- `discharge.e2e-spec.ts`: no signed summary → 409; success closes the encounter and frees the bed, emits the event.
- `missed-dose.job.spec.ts`: overdue DUE → MISSED once.

## 9. Acceptance criteria

- [ ] A bed can never have two open assignments (DB constraint).
- [ ] The bed board reflects changes in real time.
- [ ] Ward-based nurse access enforced via `ClinicalAccessService`.
- [ ] The discharge event is consumed by QR (04) and billing (10).
