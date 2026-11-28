# Frontend 11 — QR Scanner Interface

## 1. Goal

Provide one reusable, secure QR scanning component and a standalone `/scan` page, so any authorised staff member can identify a patient by scanning their card. The result shown depends on the scanner's permissions.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md` (QR rules)
- `docs/prompts/backend/04-patient-identity-and-qr.md`
- Frontend 01, 02

## 3. Scope

**In:** `QrScanner` component (html5-qrcode), `/scan` page, payload parsing and validation, resolve via the API, permission-aware result card, manual entry fallback, camera permission handling, USB/hand-held scanner (keyboard wedge) support.
**Out:** QR generation (lives in reception/patient portals using `qrcode`), specimen barcode logic beyond passing the decoded text to a callback.

## 4. Routes & screens

| Route      | Purpose                                                                                                        | Main components                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `/scan`    | Standalone scanner for any staff role                                                                          | `QrScanner`, `ScanResultCard`, `ManualTokenEntry` |
| (embedded) | Used in `/reception/scan`, `/laboratory/scan`, `/pharmacy/scan`, `/billing/scan`, and nursing MAR verification | `QrScanner` with an `onResolved` callback         |

**Component API** (`src/features/qr/components/qr-scanner.tsx`, client-only via `dynamic(..., { ssr: false })`):

```ts
type QrScannerProps = {
  onDecoded?: (text: string) => void; // raw text (e.g. specimen barcode)
  onResolved?: (patient: ScannedPatient) => void; // after API resolve
  mode?: 'patient' | 'raw'; // default "patient"
  paused?: boolean;
};
```

## 5. Data & API

- Payload format: `nanakflow:p:<token>`. Parse it with `parseQrPayload()` from `@nanak-flow/shared`. Reject anything else **locally**, without calling the API ("This is not a nanak-flow patient card"). Never open URLs found in scanned codes.
- `POST /patients/qr/resolve` `{ token }` (token in the **body**, never in the URL) → `{ patientId, displayName, age, sex, mrnMasked, photoUrl?, allowedActions: string[] }`. The server audits every resolve and rate-limits it.
- Errors: `QR_REVOKED` → "This card has been replaced. Ask the patient for their new card." `QR_NOT_FOUND`, `FORBIDDEN`, `RATE_LIMITED`. Map each to a friendly `ErrorState`.
- Don't cache resolve results (`useMutation`, not `useQuery`).

## 6. UX, states & accessibility

- **Camera**: request permission only on a user gesture ("Start scanning"). Handle denied, no camera, and insecure context (camera needs HTTPS or localhost) with clear instructions. Prefer the rear camera on mobile and offer a camera switcher. Stop the camera on unmount, route change, tab hidden, or successful scan.
- **Throttling**: ignore repeat decodes of the same text for 3 seconds. Pause scanning while a resolve is in flight.
- Feedback: visual frame highlight + optional short beep (off by default) + live region announcement ("Patient found: J. Doe").
- **Keyboard-wedge scanners**: a focused input accepts rapid keystrokes ending in Enter and is treated as a decode.
- **Manual entry fallback**: input for the token (for damaged cards), with the same validation.
- **Result card**: a minimal identity (name, age/sex, masked MRN, photo) so staff can visually confirm the patient, plus "Confirm this is the patient" and action buttons from `allowedActions` (e.g. Open chart, Check in, View prescriptions, Open account). Show nothing clinical on this card.
- Fully keyboard operable. Never auto-navigate without the confirmation step in clinical contexts (MAR).

## 7. Permissions

- `/scan` requires `patient_qr:resolve` (all staff roles; not PATIENT).
- The actions shown come from the server's `allowedActions`, intersected with the `usePermission` checks.

## 8. Tests

- Unit: `parseQrPayload` accepts valid tokens and rejects URLs, JSON, PHI-like strings, and over-length input.
- Component (mock html5-qrcode): duplicate decode throttled; camera stopped on unmount; manual entry works; revoked-card error message.
- Playwright (inject a decode via the manual entry or a test hook): scan → confirm patient → "Check in" visible for a receptionist; the same scan as a lab tech shows "View lab orders" instead.

## 9. Acceptance criteria

- [ ] Reusable `QrScanner` works with camera, hand-held scanner and manual entry
- [ ] Only `nanakflow:p:` payloads accepted; token sent in the POST body
- [ ] Camera lifecycle handled (permission, stop, errors)
- [ ] Result card shows minimal identity and permission-based actions only
- [ ] Revoked/invalid/rate-limited cases handled clearly
- [ ] No PHI in QR, URL, logs or cache
