# Frontend 07 — Laboratory Portal

## 1. Goal

Let lab technicians work the order queue end-to-end: receive orders, collect/label samples, enter and verify results with reference ranges, flag critical values, and release results to clinicians.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/prompts/backend/07-laboratory.md`, `backend/04-patient-identity-and-qr.md`
- Frontend 01, 02, 11

## 3. Scope

**In:** work queue, specimen collection and labelling, result entry, verification (second person for critical values if configured), critical value notification, test catalogue (read-only), lab analytics.
**Out:** ordering tests (the doctor does this), billing.

## 4. Routes & screens

| Route                          | Purpose                                               | Main components                                                                                                                                                           |
| ------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/laboratory`                  | Work queue                                            | `DataTable` grouped by status (Ordered → Collected → In progress → Awaiting verification → Released), priority badges (STAT on top), filters (department, priority, date) |
| `/laboratory/orders/[orderId]` | Order detail                                          | `PatientBanner` (minimal: name, age/sex, MRN), ordering doctor, clinical notes, tests, `SpecimenPanel`, `ResultEntryForm`                                                 |
| `/laboratory/scan`             | Scan patient QR or specimen barcode to open the order | `QrScanner`                                                                                                                                                               |
| `/laboratory/catalogue`        | Tests, units, reference ranges                        | read-only `DataTable`                                                                                                                                                     |
| `/laboratory/analytics`        | Turnaround time, volume                               | `Chart`s (TAT by test, daily volume)                                                                                                                                      |

## 5. Data & API

- `GET /lab-orders?status&priority&cursor` → `["lab-orders",hospitalId,filters]`
- `GET /lab-orders/:id`
- `POST /lab-orders/:id/collect` `{ specimenType, collectedAt }` → returns a specimen ID for the label
- `PUT /lab-orders/:id/results` (draft), `POST /lab-orders/:id/results/submit`, `POST /lab-orders/:id/results/verify`, `POST /lab-orders/:id/results/amend` `{ reason }`
- `GET /lab-tests` (catalogue with reference ranges by sex/age)
- `GET /lab/analytics?from&to`
- Socket.IO: `lab-order:created` → invalidate the queue (with sound/visual cue for STAT, sound off by default).

## 6. UX, states & accessibility

- **Result entry**: numeric inputs with units shown, and the reference range displayed next to each field. Auto-flag as normal/low/high/critical as the user types (icon + text, never colour only). Critical values require a confirmation and a "Clinician notified" step (name + time), and the server emits a notification to the ordering doctor.
- Implausible values (outside analyser limits) are blocked with a message.
- **Verification**: the verifier sees the values read-only with the flags, and can approve or return with a comment. When verification is required, the person who entered the results cannot verify them (UI hint; server enforces).
- Released results are immutable. Corrections go through **Amend** with a reason, and the history stays visible.
- **Specimen label**: printable label containing specimen ID barcode, MRN, name initials + DOB, and test codes. Keep PHI on the label minimal.
- Queue: STAT rows pinned and marked, with keyboard row actions.

## 7. Permissions

- Portal requires `laboratory:access`.
- `lab_order:read`, `specimen:collect`, `lab_result:enter`, `lab_result:verify`, `lab_result:amend`.
- Lab staff see only the demographics needed and the order's clinical notes, **not** the full chart.

## 8. Tests

- Component: flag computation against reference ranges (sex/age specific); critical value requires the notification step; released result read-only.
- Playwright: order arrives → collect specimen → enter results with one critical → notify → verify (as second user) → released and visible in the doctor portal.

## 9. Acceptance criteria

- [ ] Queue live-updates, with STAT prioritised
- [ ] Collection produces a printable label
- [ ] Results auto-flag against ranges; critical workflow enforced
- [ ] Verification and amendment flows with history
- [ ] Lab staff cannot browse full patient records
