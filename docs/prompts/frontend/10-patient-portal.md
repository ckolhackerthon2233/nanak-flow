# Frontend 10 — Patient Self-Service Portal

## 1. Goal

Give patients secure, simple access to their own information: profile, appointments, released results, medications, invoices, and their digital patient QR card. The audience is non-clinical users, often on phones.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md`
- `docs/prompts/backend/02-authentication-and-rbac.md`, `03-patient-management.md`, `04-patient-identity-and-qr.md`, `06-appointments-and-encounters.md`, `10-billing.md`, `11-notifications-and-resend.md`
- Frontend 01, 02

## 3. Scope

**In:** patient activation/sign-up via invite link, dashboard, profile/contact update, appointments (view/request/cancel), released lab results with plain-language ranges, active medications, visit summaries, invoices/receipts, QR card (view/download/rotate), notification preferences.
**Out:** messaging clinicians (future), online payments (future), proxy/guardian access (future — design the data so it can be added later).

## 4. Routes & screens

| Route                   | Purpose                                                             | Main components                                                                                        |
| ----------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/activate?token=`      | Accept the invite emailed via Resend; set password                  | `ActivateAccountForm` (token is single-use; strip it from the URL after reading with `router.replace`) |
| `/patient`              | Dashboard                                                           | next appointment card, recent results, outstanding balance, quick "Show my QR"                         |
| `/patient/appointments` | Upcoming/past                                                       | list, `RequestAppointmentForm`, cancel with confirm                                                    |
| `/patient/results`      | Released lab results only                                           | grouped by date, each value with range and status badge, trend `Chart` for repeated tests              |
| `/patient/medications`  | Active and past medications                                         | list with instructions                                                                                 |
| `/patient/visits`       | Visit summaries (signed, patient-visible only)                      | list → detail                                                                                          |
| `/patient/billing`      | Invoices and receipts                                               | list, receipt view                                                                                     |
| `/patient/qr`           | Digital patient card                                                | `PatientQrCard` (QR from API token, name, MRN), download PNG, "Replace card"                           |
| `/patient/profile`      | Contact info, emergency contact, notification preferences, password | forms                                                                                                  |

## 5. Data & API

- `GET /me/patient` (own patient record; the server resolves the patient from the session — **never** pass a patient ID from the client for self-access)
- `GET /me/appointments`, `POST /me/appointments/requests`, `POST /me/appointments/:id/cancel`
- `GET /me/lab-results` (released only), `GET /me/medications`, `GET /me/visits`, `GET /me/invoices`
- `GET /me/qr` → `{ payload }`; `POST /me/qr/rotate`
- `PATCH /me/patient/contact`, `PATCH /me/notification-preferences`
- Query keys under `["me", ...]`. `gcTime` short. Cleared on logout.

## 6. UX, states & accessibility

- Mobile-first, large touch targets, plain language (aim for roughly a grade-8 reading level), no clinical jargon without explanation.
- Results: show "High"/"Low"/"Normal" with icon + text and the reference range. Add a note: "Talk to your doctor about what these results mean." Results the doctor hasn't released never appear.
- **QR card**: QR generated client-side with `qrcode` from the payload (`nanakflow:p:<token>` — **no medical or personal data in the QR**). Brightness hint for scanning. Download as PNG. "Replace card" goes through `ConfirmDialog` explaining that old printed cards stop working.
- Cancelling an appointment requires a confirm dialog. Show the cancellation cut-off rule from the hospital settings.
- Empty states are friendly ("You have no upcoming appointments" + "Request one").
- Session timeout is longer than for staff, still with a warning dialog.

## 7. Permissions

- Role `PATIENT` with `self:*` permissions only. A patient can only ever access their own record (enforced server-side by the session).
- No access to staff portals. Visiting `/doctor` etc. shows `/forbidden`.

## 8. Tests

- Component: results show status text + icon; QR payload matches `^nanakflow:p:[A-Za-z0-9_-]+$` and contains no name/DOB; activation token removed from the URL.
- Playwright: activate via invite link → set password → log in → view QR → rotate → old payload differs from new → view released result → request appointment.

## 9. Acceptance criteria

- [ ] Activation flow works from the Resend invite; token single-use and stripped from the URL
- [ ] Patient sees only their own, released, patient-visible data
- [ ] QR card shows the opaque token only; download and rotation work
- [ ] Mobile layout is fully usable; WCAG AA
- [ ] Logout clears all cached data
