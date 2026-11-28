# Backend 04 — Patient Identity and QR

## 1. Goal

Give every patient a revocable, opaque QR identifier that staff can scan to open the patient's record quickly and safely. A QR code is **only a lookup key**. It must never contain or reveal PHI.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md` (QR section)
- Prompts `02`, `03`
- Frontend counterpart: `docs/prompts/frontend/11-qr-scanner-interface.md`

## 3. Scope

**In**: token issuance, rotation, revocation, the scan/resolve endpoint, QR image generation (server-side PNG/SVG via `qrcode`), and wristband/card print data.
**Out**: scanner UI (frontend 11) and offline scanning.

## 4. Data model

```prisma
model PatientQrToken {
  id          String        @id @default(uuid())
  hospitalId  String
  patientId   String
  tokenHash   String        @unique        // sha256(token) hex
  purpose     QrPurpose     @default(IDENTITY)
  status      QrTokenStatus @default(ACTIVE)
  issuedById  String
  issuedAt    DateTime      @default(now()) @db.Timestamptz
  expiresAt   DateTime?     @db.Timestamptz // null = until revoked; wristbands may expire at discharge
  revokedAt   DateTime?     @db.Timestamptz
  revokedById String?
  revokeReason String?
  lastScannedAt DateTime?   @db.Timestamptz
  @@index([hospitalId, patientId, status])
}
enum QrPurpose { IDENTITY WRISTBAND }
enum QrTokenStatus { ACTIVE REVOKED EXPIRED }
```

## 5. API endpoints

| Method | Path                                             | Permission          | Description                                                                                                    |
| ------ | ------------------------------------------------ | ------------------- | -------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/patients/:id/qr-tokens`                 | `patient_qr:issue`  | Issue a new token (revokes the previous ACTIVE token of the same purpose); returns the token **once** + QR SVG |
| GET    | `/api/v1/patients/:id/qr-tokens`                 | `patient_qr:read`   | List token metadata (never the token or hash)                                                                  |
| POST   | `/api/v1/patients/:id/qr-tokens/:tokenId/revoke` | `patient_qr:revoke` | Revoke with a reason                                                                                           |
| POST   | `/api/v1/qr/resolve`                             | `patient_qr:scan`   | Body `{ payload }` → minimal patient summary + permitted next actions                                          |
| GET    | `/api/v1/me/qr`                                  | `PATIENT`           | Patient's own active identity QR (SVG)                                                                         |

## 6. Business rules & access control

- **Token**: `crypto.randomBytes(32)` → base64url (256 bits; the minimum is 128). The QR payload is exactly `nanakflow:p:<token>`. No name, MRN, DOB, hospital name, or URL containing identifiers.
- Store only `sha256(token)`. The plaintext token is returned once at issuance (for printing) and for the patient's own `/me/qr`. To support `/me/qr` without storing plaintext, regenerate it on demand: issuing a new token is acceptable, or derive it as `HMAC(QR_TOKEN_SECRET, tokenId)` and store the hash of the derived value. Pick the HMAC approach, add `QR_TOKEN_SECRET` to `.env.example` and the env docs, and document the choice in `security-and-access-control.md`.
- `resolve` flow:
  1. Parse the payload strictly with a regex `^nanakflow:p:[A-Za-z0-9_-]{43}$`. Anything else → 400 `INVALID_QR` (an unknown format must not hit the DB).
  2. Hash it and look it up. Not found, revoked, or expired → 404 `QR_NOT_RECOGNISED` (same response for all three, so nothing can be enumerated).
  3. If the token's `hospitalId` ≠ `ctx.hospitalId` → 404 (same response).
  4. Run `ClinicalAccessService` for the caller's role and purpose. Reception gets demographics-lite. Clinicians without a relationship get the identity summary plus a "request break-glass" action, but no clinical data.
  5. Return `{ patientId, mrn, displayName, dateOfBirth, sex, photoUrl?, alerts: { hasSevereAllergy }, actions: [...] }`.
  6. Update `lastScannedAt` and write an audit row.
- Rate-limit `resolve` to 30/min per user. Five consecutive `QR_NOT_RECOGNISED` results from one user within 5 minutes → audit `qr.scan.suspicious` and notify admins via realtime.
- Revoke immediately when a wristband or card is lost. Wristband tokens auto-expire when the admission is discharged (listen for the `admission.discharged` event from 09).
- A merged or deceased patient's tokens are revoked automatically.

## 7. Audit & notifications

- Audit: `qr.issued`, `qr.revoked`, `qr.scan.success` (patientId, scanner, purpose), `qr.scan.failure` (no token value, only a reason code), `qr.scan.suspicious`.
- No email is sent on scan. Optionally email the patient on `qr.issued` ("A new patient card was issued"), with no QR in the email.

## 8. Tests required

- `qr-token.spec.ts`: token length/entropy; payload format; only the hash is persisted; the plaintext is never logged (spy on the logger).
- `qr-resolve.e2e-spec.ts`: valid → 200 minimal summary; malformed → 400; revoked → 404; expired → 404; other hospital → 404 with an identical body to "not found"; receptionist gets no clinical fields; unrelated doctor gets the break-glass action and no clinical data; audit row written on success and failure.
- `qr-rotation.e2e-spec.ts`: issuing a new token revokes the old one.
- `qr-rate-limit.e2e-spec.ts`: suspicious scan detection fires.

## 9. Acceptance criteria

- [ ] Decoding any generated QR yields only `nanakflow:p:<opaque>`.
- [ ] The DB contains no plaintext tokens.
- [ ] Every scan (success or failure) is audited.
- [ ] Responses don't distinguish revoked, expired, unknown, and other-hospital tokens.
- [ ] Security docs updated with the token derivation decision.
