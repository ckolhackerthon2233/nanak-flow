# Frontend 04 — Reception Portal

## 1. Goal

Let reception staff register patients quickly and accurately, avoid duplicate records, issue patient QR cards, schedule appointments, and manage the daily check-in queue.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`, `docs/architecture/security-and-access-control.md`
- `docs/prompts/backend/03-patient-management.md`, `backend/04-patient-identity-and-qr.md`, `backend/06-appointments-and-encounters.md`
- Frontend 01, 02, 11 (scanner component)

## 3. Scope

**In:** front-desk dashboard/queue, patient registration with duplicate detection, patient demographics edit, QR card issue/print, appointment booking/rescheduling/cancellation, check-in.
**Out:** clinical notes, billing payments (link to billing), the patient's medical history.

## 4. Routes & screens

| Route                                  | Purpose                                 | Main components                                                                                                                        |
| -------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `/reception`                           | Today's queue                           | `QueueBoard` (columns: Scheduled → Checked in → With doctor → Done), `StatCard`s, quick actions (Register, Book, Scan QR)              |
| `/reception/patients/new`              | Register patient                        | `PatientRegistrationForm` (multi-step: identity → contact → emergency contact → insurance/payer → consent), `DuplicateCandidatesPanel` |
| `/reception/patients/[patientId]`      | Demographic profile                     | `PatientBanner`, demographics card, appointments list, `QrCardPanel`                                                                   |
| `/reception/patients/[patientId]/edit` | Edit demographics                       | same form, edit mode                                                                                                                   |
| `/reception/appointments`              | Calendar/list of appointments           | day/week view by doctor/department, filters                                                                                            |
| `/reception/appointments/new`          | Book appointment                        | `AppointmentForm` (patient picker, department, doctor, slot picker showing availability)                                               |
| `/reception/scan`                      | Scan patient QR → open profile/check-in | `QrScanner` from 11                                                                                                                    |

## 5. Data & API

- `POST /patients/duplicates/check` (name, DOB, phone, national ID) → candidates with a match score. Call it debounced on the identity step.
- `POST /patients`, `GET /patients/:id`, `PATCH /patients/:id`
- `GET /patients/:id/qr` → `{ token, payload }` (payload = `nanakflow:p:<token>`). Generate the QR image client-side with `qrcode`. `POST /patients/:id/qr/rotate` revokes the old card.
- `GET /appointments?date&doctorId&departmentId&status`, `POST /appointments`, `PATCH /appointments/:id` (reschedule/cancel with reason), `POST /appointments/:id/check-in` (creates an encounter)
- `GET /doctors/:id/availability?date`
- Socket.IO: `appointment:updated` and `queue:updated` (room per hospital) → invalidate `["appointments",hospitalId,date]`.
- Registration triggers a Resend welcome/portal-invite email on the server if the patient provides an email and consents.

## 6. UX, states & accessibility

- Registration is optimised for speed: logical tab order, autofocus on the first field, `Enter` advances steps, inline Zod errors, DOB with age preview, phone in E.164.
- **Duplicate detection**: when candidates score high, show a prominent panel listing matching fields. The receptionist must choose "Use existing" or "Create new anyway" (with a reason). Never silently auto-merge.
- Required consent checkbox (data processing). Optional portal-access consent.
- **QR card**: printable card (CSS `@media print`) showing hospital name, patient name, MRN and QR. **The QR encodes only the opaque token.** Rotating it uses `ConfirmDialog` ("The old card will stop working").
- Cancelling an appointment requires a reason. Moving an appointment to the past is blocked.
- The queue board works by keyboard (move card via action menu, not drag-only) and updates live.

## 7. Permissions

- Portal requires `reception:access`.
- `patient:create`, `patient:update_demographics`, `patient:read_demographics` (**not** clinical records), `patient_qr:issue`, `patient_qr:rotate`, `appointment:create|update|cancel|check_in`.
- Reception cannot view diagnoses, notes, lab results or prescriptions. Don't render those sections or links.

## 8. Tests

- Component: registration step validation; duplicate panel forces a decision; QR panel never renders demographic data inside the QR payload (assert the payload matches `^nanakflow:p:[A-Za-z0-9_-]+$`).
- Playwright: register a new patient → duplicate warning on the second attempt → book appointment → check in → appears in the "Checked in" column.

## 9. Acceptance criteria

- [ ] Patient registered in under 1 minute by keyboard only
- [ ] Duplicate candidates shown and explicitly resolved
- [ ] QR card prints; payload is the opaque token only; rotation works
- [ ] Appointments booked against real availability; reschedule/cancel with reason
- [ ] Check-in updates the queue live for all reception users
- [ ] No clinical data visible to reception
