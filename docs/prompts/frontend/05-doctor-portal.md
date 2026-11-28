# Frontend 05 — Doctor Portal

## 1. Goal

Give doctors a fast, safe consultation workspace: their schedule, a complete patient chart, documenting encounters, ordering labs, prescribing, and requesting admission. This is the portal with the highest clinical-safety stakes.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md` (clinical relationship, break-glass)
- `docs/prompts/backend/05-medical-records.md`, `06-appointments-and-encounters.md`, `07-laboratory.md`, `08-pharmacy-and-prescriptions.md`, `09-nursing-and-admissions.md`
- Frontend 01, 02, 11

## 3. Scope

**In:** doctor dashboard, my patients, patient chart (summary, timeline, problems, allergies, medications, vitals, labs, documents), encounter/consultation note, lab ordering, e-prescribing, admission request, break-glass access.
**Out:** dispensing, billing, nurse charting (read-only display only).

## 4. Routes & screens

| Route                                                | Purpose                                                          | Main components                                                                                                                                                            |
| ---------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/doctor`                                            | Today: my appointments, waiting patients, results needing review | `AppointmentList`, `ResultsInbox` (abnormal first), `StatCard`s                                                                                                            |
| `/doctor/patients`                                   | Patients with an active care relationship                        | `DataTable` + search                                                                                                                                                       |
| `/doctor/patients/[patientId]`                       | Patient chart                                                    | `PatientBanner` (sticky, allergies always visible), tabs: Summary · Timeline · Encounters · Labs · Medications · Vitals · Documents                                        |
| `/doctor/encounters/[encounterId]`                   | Consultation workspace                                           | `EncounterNoteEditor` (SOAP: subjective/objective/assessment/plan), `DiagnosisPicker` (ICD-10 search), `VitalsPanel`, side actions: Order labs · Prescribe · Admit · Refer |
| `/doctor/encounters/[encounterId]/orders/lab`        | Lab order                                                        | `LabOrderForm` (test catalogue search, priority routine/urgent/STAT, clinical notes)                                                                                       |
| `/doctor/encounters/[encounterId]/prescriptions/new` | Prescribe                                                        | `PrescriptionForm` (drug search, dose, route, frequency, duration, quantity, instructions)                                                                                 |

## 5. Data & API

- `GET /doctor/dashboard` → `["doctor","dashboard",hospitalId]`
- `GET /patients/:id/chart-summary`, `/patients/:id/timeline?cursor`, `/patients/:id/allergies`, `/patients/:id/problems`, `/patients/:id/medications`, `/patients/:id/vitals?range`, `/patients/:id/lab-results`, `/patients/:id/documents`
- `GET/PATCH /encounters/:id`, `POST /encounters/:id/notes` (autosave draft every 10s and on blur), `POST /encounters/:id/sign` (locks the note; later changes are **addenda**, never edits)
- `POST /lab-orders`, `POST /prescriptions`, `POST /prescriptions/check` (allergy/interaction/duplicate warnings), `POST /admissions/requests`
- `POST /patients/:id/access/break-glass` `{ reason }` → time-limited access
- A `403` with `code: "NO_CARE_RELATIONSHIP"` → show the `BreakGlassPrompt`.
- Socket.IO: `lab-result:ready` (for my orders) → toast + invalidate `["doctor","dashboard"]` and `["patients",id,"lab-results"]`.
- Show a vitals trend `Chart` (BP, HR, temp, SpO₂) with normal-range bands.

## 6. UX, states & accessibility

- **Allergies always visible** in the sticky `PatientBanner`. The prescription form re-shows allergies next to the drug field.
- **Prescription safety**: before submit, call `/prescriptions/check`. Show severe interactions or allergy conflicts as a blocking `ConfirmDialog` that requires an override reason. Show moderate ones as an inline warning. Dose fields use units explicitly, never bare numbers.
- **Abnormal lab values**: high/low/critical marked with `StatusBadge` (icon + text) plus the reference range. Critical results are pinned at the top of the inbox and must be acknowledged.
- **Break-glass**: the prompt explains that access is logged and reviewed, and requires a reason (≥ 10 chars) and confirmation. Afterwards a persistent abnormal-coloured banner reads "Emergency access — logged" with a countdown.
- Unsaved-changes guard on the note editor. Signed notes are read-only with an "Add addendum" action.
- Timeline uses infinite scroll with a keyboard-accessible "Load more" button.
- Clear loading skeletons per tab. A failing tab shows its own error and doesn't break the chart.

## 7. Permissions

- Portal requires `doctor:access`.
- `medical_record:read|write`, `encounter:sign`, `lab_order:create`, `prescription:create`, `admission:request`, `break_glass:use`.
- Chart access requires a care relationship (assigned/appointment/admission) or active break-glass. The server enforces this; the UI handles the 403 gracefully.

## 8. Tests

- Component: `PrescriptionForm` blocks submit on a severe interaction until a reason is entered; `PatientBanner` shows severe allergy; lab value badge thresholds; signed note is read-only.
- Playwright: open appointment → start encounter → write SOAP → order CBC → prescribe (trigger the allergy warning) → sign. Also: open a non-assigned patient → break-glass with reason → banner visible.

## 9. Acceptance criteria

- [ ] Chart tabs load independently with proper states
- [ ] Notes autosave, sign and lock; addenda supported
- [ ] Lab orders and prescriptions submit; safety checks block severe issues without an override reason
- [ ] Abnormal/critical results clearly flagged with icon + text, and acknowledgeable
- [ ] Break-glass flow works and is visibly indicated
- [ ] Real-time result notifications work
