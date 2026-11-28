# Backend 07 — Laboratory

## 1. Goal

Implement the lab workflow: test catalogue, orders from clinicians, specimen collection, result entry, verification, abnormal/critical flagging, and result release to the ordering doctor and (later) the patient.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`
- `docs/architecture/security-and-access-control.md`
- Prompts `02`, `03`, `05`, `06`

## 3. Scope

**In**: `LabTest` catalogue (incl. panels), `LabOrder` with lifecycle, specimen barcode labels, `LabResult` (numeric/text/coded), reference ranges, flags, critical value escalation, verification, and amended results.
**Out**: instrument interfaces (HL7/ASTM), external reference labs, and microbiology culture workflows (leave extension notes).

## 4. Data model

```prisma
model LabTest {
  id            String   @id @default(uuid())
  hospitalId    String
  code          String                       // local code; optional loincCode
  loincCode     String?
  name          String
  specimenType  SpecimenType
  resultType    LabResultType
  unit          String?
  refLow        Decimal? @db.Decimal(12,4)
  refHigh       Decimal? @db.Decimal(12,4)
  criticalLow   Decimal? @db.Decimal(12,4)
  criticalHigh  Decimal? @db.Decimal(12,4)
  refRangeText  String?                      // for text/coded results
  turnaroundMinutes Int?
  isPanel       Boolean  @default(false)
  panelItems    LabPanelItem[] @relation("panel")
  priceMinor    Int?                         // used by billing (10)
  isActive      Boolean  @default(true)
  @@unique([hospitalId, code])
}
model LabPanelItem { panelId String; testId String; sortOrder Int; @@id([panelId, testId]) }
enum SpecimenType { BLOOD SERUM PLASMA URINE STOOL CSF SWAB SPUTUM TISSUE OTHER }
enum LabResultType { NUMERIC TEXT CODED }

model LabOrder {
  id            String         @id @default(uuid())
  hospitalId    String
  patientId     String
  encounterId   String
  orderedById   String
  testId        String
  priority      LabPriority    @default(ROUTINE)
  status        LabOrderStatus @default(ORDERED)
  clinicalInfo  String?
  specimenBarcode String?      @unique
  collectedAt   DateTime?      @db.Timestamptz
  collectedById String?
  receivedAt    DateTime?      @db.Timestamptz
  cancelledAt   DateTime?      @db.Timestamptz
  cancelReason  String?
  rejectReason  String?        // e.g. haemolysed specimen
  createdAt     DateTime       @default(now()) @db.Timestamptz
  updatedAt     DateTime       @updatedAt @db.Timestamptz
  results       LabResult[]
  @@index([hospitalId, status, priority, createdAt])
  @@index([hospitalId, patientId, createdAt])
}
enum LabPriority { ROUTINE URGENT STAT }
enum LabOrderStatus { ORDERED SPECIMEN_COLLECTED IN_PROGRESS RESULTED VERIFIED CANCELLED SPECIMEN_REJECTED }

model LabResult {
  id            String     @id @default(uuid())
  hospitalId    String
  orderId       String
  testId        String                        // component test for panels
  valueNumeric  Decimal?   @db.Decimal(12,4)
  valueText     String?
  unit          String?
  flag          LabFlag    @default(NORMAL)
  isCritical    Boolean    @default(false)
  enteredById   String
  enteredAt     DateTime   @default(now()) @db.Timestamptz
  verifiedById  String?
  verifiedAt    DateTime?  @db.Timestamptz
  supersedesId  String?                       // amended result chain
  status        LabResultStatus @default(PRELIMINARY)
  comment       String?
  criticalAcknowledgedById String?
  criticalAcknowledgedAt DateTime? @db.Timestamptz
  @@index([hospitalId, orderId])
}
enum LabFlag { NORMAL LOW HIGH CRITICAL_LOW CRITICAL_HIGH ABNORMAL }
enum LabResultStatus { PRELIMINARY FINAL AMENDED }
```

## 5. API endpoints

| Method         | Path                                           | Permission                          | Description                                       |
| -------------- | ---------------------------------------------- | ----------------------------------- | ------------------------------------------------- |
| GET/POST/PATCH | `/api/v1/lab/tests`                            | `lab_test:read` / `lab_test:manage` | Catalogue                                         |
| POST           | `/api/v1/encounters/:id/lab-orders`            | `lab_order:create`                  | Order one or more tests (panels expand)           |
| GET            | `/api/v1/patients/:id/lab-orders`              | `lab_order:read`                    | Patient's orders + results                        |
| GET            | `/api/v1/lab/worklist`                         | `lab_order:process`                 | Queue `?status&priority`, STAT first              |
| POST           | `/api/v1/lab-orders/:id/collect`               | `lab_order:collect`                 | Generate barcode → `SPECIMEN_COLLECTED`           |
| POST           | `/api/v1/lab-orders/:id/receive`               | `lab_order:process`                 | → `IN_PROGRESS`                                   |
| POST           | `/api/v1/lab-orders/:id/reject-specimen`       | `lab_order:process`                 | With reason → `SPECIMEN_REJECTED`; notify orderer |
| POST           | `/api/v1/lab-orders/:id/results`               | `lab_result:enter`                  | Enter results → `RESULTED`                        |
| POST           | `/api/v1/lab-orders/:id/verify`                | `lab_result:verify`                 | → `VERIFIED`, results `FINAL`                     |
| POST           | `/api/v1/lab-results/:id/amend`                | `lab_result:verify`                 | New result superseding the old one                |
| POST           | `/api/v1/lab-results/:id/acknowledge-critical` | `lab_result:acknowledge`            | Ordering clinician acknowledges                   |
| POST           | `/api/v1/lab-orders/:id/cancel`                | `lab_order:cancel`                  | Only before `IN_PROGRESS`                         |
| GET            | `/api/v1/me/lab-results`                       | `PATIENT`                           | Released, verified results                        |

## 6. Business rules & access control

- Lifecycle: `ORDERED → SPECIMEN_COLLECTED → IN_PROGRESS → RESULTED → VERIFIED`, with `CANCELLED` (from ORDERED/SPECIMEN_COLLECTED) and `SPECIMEN_REJECTED` (from SPECIMEN_COLLECTED/IN_PROGRESS → re-collect creates a new order linked by `replacesOrderId`). Invalid → 409.
- Only clinicians with a relationship to the patient can order. Lab technicians see patients **only through their worklist** (name, MRN, DOB, test, clinical info). No access to notes.
- The specimen barcode is opaque (`LAB-<base32 random 10>`), with no PHI.
- Flag computation is server-side from the catalogue ranges. The client never sends the flag. Critical → `isCritical = true`.
- **Four-eyes verification**: the verifier must differ from the person who entered the result (configurable per hospital; default on).
- **Critical values**: on result entry with `isCritical`, immediately notify the ordering doctor (realtime `lab.critical_result` to `user:<orderedById>` and the department room). If not acknowledged within 30 min, escalate to the attending/department head (scheduled check). Acknowledgement is recorded and audited.
- Results are never deleted or edited after `FINAL`. Amendment creates a new `LabResult` (`supersedesId`), marks the old one `AMENDED`, and notifies the orderer.
- Patient visibility: verified results are released to the portal after `LAB_RESULT_RELEASE_DELAY_HOURS` (default 24). Critical results are never auto-released until a clinician acknowledges them.
- Emit `lab_order.created` (billing adds a charge) and `lab_order.cancelled` (billing reverses it).

## 7. Audit & notifications

- Audit: `lab_order.created|collected|received|rejected|cancelled`, `lab_result.entered|verified|amended|viewed`, `lab_result.critical_notified|critical_acknowledged|critical_escalated`.
- Realtime: `lab.worklist.updated` → `hospital:<h>:department:<labId>`, `lab.result_ready` → `user:<orderedById>`, `lab.critical_result` (as above).
- Email: patient gets `lab-results-available` ("New results are available in your portal") **with no values, test names, or flags**. No emails for critical values; those use realtime plus escalation.

## 8. Tests required

- `lab-flags.spec.ts`: low/high/critical boundaries are inclusive/exclusive as documented; text results are `ABNORMAL` only when set by the tech.
- `lab-lifecycle.spec.ts`: full happy path; cancel after IN_PROGRESS → 409; rejection path.
- `lab-verification.e2e-spec.ts`: the same user verifying → 403; a different user → 200.
- `lab-critical.e2e-spec.ts`: critical → realtime event emitted to the orderer; unacknowledged → escalation job fires; acknowledgement stops escalation.
- `lab-access.e2e-spec.ts`: lab tech cannot GET patient notes; patient sees only released verified results.
- `lab-amend.e2e-spec.ts`: amend keeps history.

## 9. Acceptance criteria

- [ ] STAT orders sort first in the worklist.
- [ ] Flags computed only on the server.
- [ ] The critical value path is tested end to end with a fake clock.
- [ ] No lab values ever appear in email payloads (unit test on templates).
