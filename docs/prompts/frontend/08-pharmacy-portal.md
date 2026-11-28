# Frontend 08 — Pharmacy Portal

## 1. Goal

Let pharmacists safely review and dispense prescriptions, manage inventory and stock alerts, and keep a clear dispensing record.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/prompts/backend/08-pharmacy-and-prescriptions.md`, `backend/10-billing.md` (dispense → charge)
- Frontend 01, 02, 11

## 3. Scope

**In:** prescription queue, pharmacist verification, dispensing (full/partial), substitution with a reason, inventory list, stock adjustments, low-stock/expiry alerts.
**Out:** prescribing, purchase orders/suppliers (future), payment collection.

## 4. Routes & screens

| Route                                      | Purpose                                           | Main components                                                                                                                                                     |
| ------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/pharmacy`                                | Prescription queue                                | `DataTable` (patient, prescriber, items, priority, status: New → Verified → Dispensed / Partially dispensed / Rejected), `StatCard`s (pending, low stock, expiring) |
| `/pharmacy/prescriptions/[prescriptionId]` | Review & dispense                                 | `PatientBanner` (**allergies prominent**, weight, age), prescription items, `SafetyChecksPanel`, `DispenseForm` (batch selection FEFO, quantity, counselling notes) |
| `/pharmacy/scan`                           | Scan patient QR → open their active prescriptions | `QrScanner`                                                                                                                                                         |
| `/pharmacy/inventory`                      | Stock list                                        | `DataTable` (drug, strength, form, on hand, reorder level, nearest expiry), filters (low stock, expiring in 90 days)                                                |
| `/pharmacy/inventory/[itemId]`             | Item detail and batches                           | batch list, `StockAdjustmentDialog` (reason required), movement history                                                                                             |

## 5. Data & API

- `GET /prescriptions?status&cursor` → `["prescriptions",hospitalId,filters]`
- `GET /prescriptions/:id` (includes server safety check results: allergies, interactions, duplicate therapy, dose range)
- `POST /prescriptions/:id/verify`, `POST /prescriptions/:id/reject` `{ reason }` (notifies prescriber), `POST /prescriptions/:id/dispense` `{ items: [{ itemId, batchId, quantity, substitutedDrugId?, substitutionReason? }] }`
- `GET /inventory?lowStock&expiringWithinDays`, `GET /inventory/:id`, `POST /inventory/:id/adjustments` `{ batchId, delta, reason }`
- Socket.IO: `prescription:created`, `inventory:low-stock` → invalidate the queue/inventory.

## 6. UX, states & accessibility

- **Safety first**: `SafetyChecksPanel` lists severe issues at the top (critical badge + icon). Verifying a prescription with severe issues requires an explicit override reason through `ConfirmDialog`.
- Show the prescriber's override reason if they already overrode a warning.
- Dispensing: default to the first-expiring batch (FEFO). Block expired batches. Allow partial dispensing with remaining quantity tracked. Substitution needs a reason.
- Quantities and strengths always shown with units, using tabular numbers.
- Printable medication label (drug, dose instructions, patient name, date) and patient counselling sheet.
- Stock adjustments are append-only movements with reasons (no editing history).

## 7. Permissions

- Portal requires `pharmacy:access`.
- `prescription:read|verify|dispense|reject`, `inventory:read|adjust`.
- Pharmacists see allergies, weight, active medications and relevant lab values (e.g. renal function). They do not see full notes.

## 8. Tests

- Component: severe interaction blocks verify without a reason; FEFO batch default; expired batch disabled; partial dispense remaining calculation.
- Playwright: doctor prescription appears → pharmacist verifies → dispenses partially → status "Partially dispensed" → inventory decremented.

## 9. Acceptance criteria

- [ ] Queue live-updates; statuses accurate
- [ ] Safety checks visible and enforced with override reasons
- [ ] Dispensing supports batches, partial and substitution, and decrements stock
- [ ] Low-stock and expiry alerts visible
- [ ] Labels print correctly
