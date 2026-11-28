# Frontend 06 — Nursing Portal

## 1. Goal

Support ward nurses in managing admitted patients: ward/bed overview, admissions/transfers/discharges, vitals charting, medication administration (MAR), nursing notes, and shift handover.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md`
- `docs/prompts/backend/09-nursing-and-admissions.md`, `05-medical-records.md`, `08-pharmacy-and-prescriptions.md`
- Frontend 01, 02, 11

## 3. Scope

**In:** ward dashboard/bed board, admit (from a doctor's request), transfer, discharge workflow, vitals entry with early-warning score, MAR, nursing notes, handover summary.
**Out:** prescribing, diagnosis, billing.

## 4. Routes & screens

| Route                                      | Purpose                                        | Main components                                                                                             |
| ------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `/nursing`                                 | Ward overview for the nurse's assigned ward(s) | `WardSelector`, `BedBoard` (grid: bed, patient, acuity/NEWS2, due tasks), `TaskList` (meds due, vitals due) |
| `/nursing/admissions`                      | Pending admission requests                     | `DataTable`, `AssignBedDialog`                                                                              |
| `/nursing/patients/[patientId]`            | Inpatient view                                 | `PatientBanner`, tabs: Vitals · MAR · Notes · Orders (read-only) · Care plan                                |
| `/nursing/patients/[patientId]/vitals/new` | Record vitals                                  | `VitalsForm` (BP, HR, RR, temp, SpO₂, consciousness, pain score) with a live NEWS2 score                    |
| `/nursing/handover`                        | Shift handover                                 | auto-compiled summary per patient (SBAR), editable notes, print view                                        |

## 5. Data & API

- `GET /wards?assigned=me`, `GET /wards/:id/bed-board` → `["wards",wardId,"board"]`
- `GET /admissions/requests?status=pending`, `POST /admissions` (assign bed), `POST /admissions/:id/transfer`, `POST /admissions/:id/discharge`
- `POST /patients/:id/vitals`, `GET /patients/:id/vitals?range`
- `GET /patients/:id/mar?date`, `POST /mar/:administrationId` `{ status: given|held|refused|missed, reason?, administeredAt }`
- `GET/POST /patients/:id/nursing-notes`
- `GET /wards/:id/handover`
- Socket.IO room `hospital:<h>:ward:<id>`: `bed:updated`, `admission:requested`, `medication:due` → invalidate the board/tasks.

## 6. UX, states & accessibility

- The bed board is readable at a glance: occupied/available/cleaning states shown with icon + label, and high NEWS2 shown as `StatusBadge` critical/abnormal. Works on tablets (touch targets ≥ 44px).
- **Vitals form**: physiologically impossible values are rejected (e.g. HR > 300). Out-of-range but plausible values are accepted and flagged. NEWS2 ≥ 5 shows a prominent alert suggesting escalation to the doctor.
- **MAR safety**: scan the patient wristband/QR (via 11) to confirm the right patient before administering, when the hospital setting requires it. Show drug, dose, route and time. Marking `held`/`refused` requires a reason. Mark overdue doses clearly. Allergies stay visible.
- Discharge is a checklist (summary written, meds reconciled, billing notified) before confirm.
- Offline tolerance: if a mutation fails due to the network, keep form data and allow retry. **Do not queue PHI in localStorage.**

## 7. Permissions

- Portal requires `nursing:access`.
- `vitals:write`, `mar:administer`, `nursing_note:write`, `admission:manage`, `medical_record:read` (limited to patients on assigned wards).
- Nurses see orders and prescriptions read-only.

## 8. Tests

- Component: NEWS2 calculation matches reference examples; `VitalsForm` range validation; MAR "held" requires a reason.
- Playwright: accept admission request → assign bed → record vitals with a high score → alert shown → administer medication → appears in the MAR as given.

## 9. Acceptance criteria

- [ ] Bed board live-updates per ward
- [ ] Admit/transfer/discharge flows work, with a discharge checklist
- [ ] Vitals entry validates and computes NEWS2 with an escalation alert
- [ ] MAR records administration with reasons and optional patient-scan verification
- [ ] Handover summary generated and printable
