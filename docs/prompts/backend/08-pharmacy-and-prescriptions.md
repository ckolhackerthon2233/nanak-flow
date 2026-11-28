# Backend 08 — Pharmacy and Prescriptions

## 1. Goal

Implement electronic prescribing by doctors and dispensing by pharmacists, with allergy and duplicate checks, stock tracking by batch, partial dispensing, and an auditable chain from prescription to dispense.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`
- `docs/architecture/security-and-access-control.md`
- Prompts `02`, `03` (allergies), `05`, `06`

## 3. Scope

**In**: `Medication` catalogue, `StockBatch` inventory, `Prescription` + `PrescriptionItem`, safety checks, the pharmacy queue, `Dispense` (full/partial), returns, low-stock and expiry alerts.
**Out**: drug–drug interaction database (leave a pluggable `InteractionChecker` interface with a no-op implementation), procurement/purchase orders, and controlled-substance register (note as future).

## 4. Data model

```prisma
model Medication {
  id           String   @id @default(uuid())
  hospitalId   String
  code         String
  genericName  String
  brandName    String?
  form         DosageForm
  strength     String                        // "500 mg"
  route        Route
  unit         String                        // dispensing unit: "tablet", "ml"
  isControlled Boolean  @default(false)
  reorderLevel Int      @default(0)
  priceMinor   Int?                          // per unit, used by billing
  isActive     Boolean  @default(true)
  @@unique([hospitalId, code])
  @@index([hospitalId, genericName])
}
enum DosageForm { TABLET CAPSULE SYRUP SUSPENSION INJECTION INFUSION CREAM OINTMENT DROPS INHALER SUPPOSITORY PATCH OTHER }
enum Route { ORAL IV IM SC TOPICAL INHALED RECTAL SUBLINGUAL OPHTHALMIC OTIC NASAL OTHER }

model StockBatch {
  id           String   @id @default(uuid())
  hospitalId   String
  medicationId String
  batchNumber  String
  expiryDate   DateTime @db.Date
  quantityOnHand Int
  receivedAt   DateTime @default(now()) @db.Timestamptz
  @@unique([hospitalId, medicationId, batchNumber])
  @@index([hospitalId, medicationId, expiryDate])
}

model Prescription {
  id           String             @id @default(uuid())
  hospitalId   String
  patientId    String
  encounterId  String
  prescriberId String
  status       PrescriptionStatus @default(ACTIVE)
  notes        String?
  createdAt    DateTime           @default(now()) @db.Timestamptz
  updatedAt    DateTime           @updatedAt @db.Timestamptz
  items        PrescriptionItem[]
  @@index([hospitalId, status, createdAt])
  @@index([hospitalId, patientId])
}
enum PrescriptionStatus { ACTIVE PARTIALLY_DISPENSED DISPENSED CANCELLED EXPIRED }

model PrescriptionItem {
  id             String   @id @default(uuid())
  prescriptionId String
  medicationId   String
  dose           String                       // "500 mg"
  frequency      String                       // coded: "BID", "TID", "Q8H", "PRN"
  route          Route
  durationDays   Int?
  quantityPrescribed Int
  quantityDispensed  Int  @default(0)
  instructions   String?
  isPrn          Boolean  @default(false)
  overrideReason String?                      // set when a safety warning was overridden
  status         PrescriptionItemStatus @default(PENDING)
}
enum PrescriptionItemStatus { PENDING PARTIALLY_DISPENSED DISPENSED CANCELLED }

model Dispense {
  id             String   @id @default(uuid())
  hospitalId     String
  prescriptionItemId String
  stockBatchId   String
  quantity       Int                          // negative for returns
  dispensedById  String
  dispensedAt    DateTime @default(now()) @db.Timestamptz
  counselled     Boolean  @default(false)
  isReturn       Boolean  @default(false)
  returnReason   String?
  @@index([hospitalId, dispensedAt])
}
```

## 5. API endpoints

| Method         | Path                                         | Permission                              | Description                                              |
| -------------- | -------------------------------------------- | --------------------------------------- | -------------------------------------------------------- |
| GET/POST/PATCH | `/api/v1/pharmacy/medications`               | `medication:read` / `medication:manage` | Catalogue + search                                       |
| GET/POST       | `/api/v1/pharmacy/stock`                     | `stock:read` / `stock:manage`           | Batches, receive stock                                   |
| POST           | `/api/v1/pharmacy/stock/:batchId/adjust`     | `stock:manage`                          | Adjustment with reason (damage, count correction)        |
| POST           | `/api/v1/encounters/:id/prescriptions/check` | `prescription:create`                   | Dry-run safety check → warnings                          |
| POST           | `/api/v1/encounters/:id/prescriptions`       | `prescription:create`                   | Create (warnings require `overrideReason`)               |
| GET            | `/api/v1/patients/:id/prescriptions`         | `prescription:read`                     | History                                                  |
| POST           | `/api/v1/prescriptions/:id/cancel`           | `prescription:cancel`                   | Prescriber or senior; only undispensed items             |
| GET            | `/api/v1/pharmacy/queue`                     | `dispense:create`                       | ACTIVE / PARTIALLY_DISPENSED prescriptions, oldest first |
| POST           | `/api/v1/prescriptions/:id/dispense`         | `dispense:create`                       | `{ items: [{ itemId, quantity, batchId? }] }`            |
| POST           | `/api/v1/dispenses/:id/return`               | `dispense:return`                       | Return to stock                                          |
| GET            | `/api/v1/pharmacy/alerts`                    | `stock:read`                            | Low stock + expiring within 90 days                      |
| GET            | `/api/v1/me/prescriptions`                   | `PATIENT`                               | Own active/past prescriptions                            |

## 6. Business rules & access control

- **Safety checks** (run on `check` and again on create, server-side):
  - Allergy: compare `medicationId` and the generic name (case-insensitive) against the patient's ACTIVE allergies. SEVERE/LIFE_THREATENING → blocking warning. A prescription with a blocking warning needs `overrideReason` (≥ 10 chars), which is audited.
  - Duplicate therapy: the same generic name already active for the patient → warning.
  - Interactions: call `InteractionChecker.check(medicationIds)` (no-op in MVP).
- **Dispense**:
  - Runs in a single transaction: lock the batch rows (`SELECT … FOR UPDATE`), use FEFO (first-expiry-first-out) when no batch is given, never dispense expired batches, decrement `quantityOnHand`, increment `quantityDispensed`, and update item and prescription statuses.
  - Insufficient stock → dispense what's available only if `allowPartial: true`, otherwise 409 `INSUFFICIENT_STOCK`. Partial dispensing gives `PARTIALLY_DISPENSED`.
  - Quantity can never exceed `quantityPrescribed - quantityDispensed`.
  - The dispenser cannot be the prescriber when `isControlled` (separation of duties).
  - Re-check allergies at dispense time (the patient may have new allergies since prescribing). If a new blocking allergy is found → 409 unless the pharmacist records an override.
- Prescriptions expire after 30 days if not fully dispensed (scheduled job → `EXPIRED`).
- Pharmacists see patients only through the pharmacy queue (demographics, allergies, prescription). No notes.
- Stock adjustments always record a reason. `quantityOnHand` never goes negative (DB `CHECK` constraint).
- Emit `dispense.completed` (billing adds a charge per unit) and `dispense.returned` (billing credit).

## 7. Audit & notifications

- Audit: `prescription.created|cancelled|expired`, `prescription.safety_override`, `dispense.completed|returned`, `stock.received|adjusted`.
- Realtime: `pharmacy.queue.updated` → `hospital:<h>:department:<pharmacyId>`; `stock.low` → `hospital:<id>:pharmacy`.
- Email: optional `prescription-ready` to the patient ("Your medication is ready for collection at the pharmacy"), with **no drug names**.

## 8. Tests required

- `prescription-safety.spec.ts`: severe allergy blocks without override; override accepted and audited; duplicate therapy warns.
- `dispense.e2e-spec.ts`: full dispense → DISPENSED and stock decremented; partial → PARTIALLY_DISPENSED; over-dispense → 400; expired batch skipped; FEFO picks the earliest expiry.
- `dispense-concurrency.e2e-spec.ts`: two concurrent dispenses for the last units → one succeeds, stock never negative.
- `controlled-substance.e2e-spec.ts`: prescriber cannot dispense their own controlled prescription.
- `pharmacy-access.e2e-spec.ts`: pharmacist cannot read clinical notes.

## 9. Acceptance criteria

- [ ] Stock changes only via dispense, return, receive, or adjust. All are audited and transactional.
- [ ] Safety checks enforced server-side on both create and dispense.
- [ ] `InteractionChecker` is an injectable interface, documented for future integration.
- [ ] No drug details in any email.
