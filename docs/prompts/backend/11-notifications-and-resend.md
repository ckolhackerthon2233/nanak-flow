# Backend 11 — Notifications and Resend (extend)

## 1. Goal

The `EmailService` skeleton (with `log` and `resend` providers and typed templates) was created during initialisation. Extend it into a reliable notification system: persisted delivery tracking, retries, user preferences, in-app notifications, and all domain email templates wired to their events. **Do not rebuild the existing service.**

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/api-architecture.md` (notifications + realtime sections)
- `docs/architecture/security-and-access-control.md` (PHI-in-notifications rules)
- `docs/deployment/environment-variables.md` (`EMAIL_DELIVERY_MODE`, `RESEND_API_KEY`, `EMAIL_FROM`, optional `EMAIL_REPLY_TO`)
- Existing code: `apps/api/src/notifications/`
- Prompts `02`, `06`, `07`, `08`, `09`, `10` (the events they emit)

## 3. Scope

**In**: the `Notification` table (email + in-app), an outbox pattern for sending, retry with backoff, Resend webhook for delivery status, notification preferences, an in-app notification feed + realtime push, and a template catalogue covering every event below.
**Out**: SMS/WhatsApp (leave a `ChannelProvider` interface), push notifications, and marketing emails.

## 4. Data model

```prisma
model Notification {
  id            String             @id @default(uuid())
  hospitalId    String
  recipientUserId String?
  recipientEmail String?                     // for patients without accounts
  channel       NotificationChannel
  template      String                       // template key, e.g. "appointment-reminder"
  data          Json                         // template variables (non-PHI only)
  status        NotificationStatus @default(PENDING)
  attempts      Int                @default(0)
  nextAttemptAt DateTime?          @db.Timestamptz
  lastError     String?
  providerMessageId String?        @unique
  sentAt        DateTime?          @db.Timestamptz
  deliveredAt   DateTime?          @db.Timestamptz
  readAt        DateTime?          @db.Timestamptz // in-app
  dedupeKey     String?                      // e.g. "appointment-reminder:<appointmentId>"
  createdAt     DateTime           @default(now()) @db.Timestamptz
  @@unique([dedupeKey])
  @@index([status, nextAttemptAt])
  @@index([hospitalId, recipientUserId, createdAt])
}
enum NotificationChannel { EMAIL IN_APP }
enum NotificationStatus { PENDING SENDING SENT DELIVERED BOUNCED FAILED SKIPPED }

model NotificationPreference {
  userId      String
  category    NotificationCategory
  email       Boolean @default(true)
  inApp       Boolean @default(true)
  @@id([userId, category])
}
enum NotificationCategory { ACCOUNT APPOINTMENTS RESULTS BILLING CLINICAL_ALERTS }
```

## 5. API endpoints

| Method  | Path                                    | Permission              | Description                                                                 |
| ------- | --------------------------------------- | ----------------------- | --------------------------------------------------------------------------- |
| GET     | `/api/v1/notifications`                 | authenticated           | Own in-app feed (paginated, `?unread=true`)                                 |
| POST    | `/api/v1/notifications/:id/read`        | authenticated           | Mark read (own only)                                                        |
| POST    | `/api/v1/notifications/read-all`        | authenticated           | Mark all read                                                               |
| GET/PUT | `/api/v1/me/notification-preferences`   | authenticated           | Read/update preferences                                                     |
| POST    | `/api/v1/webhooks/resend`               | public + signature      | Resend delivery events (verify Svix signature with `RESEND_WEBHOOK_SECRET`) |
| GET     | `/api/v1/admin/notifications`           | `notification:read_all` | Delivery log for support (no `data` body for clinical categories)           |
| POST    | `/api/v1/admin/notifications/:id/retry` | `notification:retry`    | Manual retry of FAILED                                                      |

## 6. Business rules

- **Single entry point**: domain code calls `NotificationService.notify({ hospitalId, recipient, template, data, category, dedupeKey })`. It persists `Notification` rows (outbox) **inside the caller's transaction** where possible, and never calls Resend inline.
- A worker (`@nestjs/schedule`, every 10 s; swap for BullMQ later, as noted in the docs) picks `PENDING` rows with `nextAttemptAt <= now()` using `FOR UPDATE SKIP LOCKED`, renders the template, and calls the existing `EmailService.send(template, to, data)`.
- Retry: exponential backoff (1 m, 5 m, 30 m, 2 h, 6 h). After 5 attempts → `FAILED` plus an admin in-app alert. Don't retry 4xx validation errors from Resend.
- `EMAIL_DELIVERY_MODE=log` (default) → the log provider writes subject + recipient (masked: `j***@example.com`) to the logger and marks the row `SENT`. **Never send real email in dev or test.** `resend` requires `RESEND_API_KEY` and `EMAIL_FROM` (validated at startup only when mode=resend).
- Use idempotency via `dedupeKey`. Pass the Resend `Idempotency-Key` header = notification id.
- Preferences: `ACCOUNT` (verification, reset, password changed) and `CLINICAL_ALERTS` for staff can't be disabled. Others respect preferences (`SKIPPED` if disabled).
- Webhook: update status to `DELIVERED`/`BOUNCED` by `providerMessageId`. Hard bounce → set `user.emailBounced = true` and stop emailing until the email changes.
- **PHI rule (enforced)**: templates receive only allow-listed variables. Each template declares a Zod schema for its `data`, and the schemas must not include diagnosis, result values, drug names, or note text. Emails always direct the user to the portal for details.
- Templates: typed TS functions in `src/notifications/templates/` returning `{ subject, html, text }`, sharing a base layout (hospital name, footer, "Do not reply"). Escape all interpolated values.
- In-app notifications are stored and pushed via the realtime gateway to `user:<id>` as `notification.created`.

## 7. Templates to implement / wire

| Template                                                              | Trigger event               | Recipient       |
| --------------------------------------------------------------------- | --------------------------- | --------------- |
| `email-verification`, `password-reset`, `password-changed`            | Better Auth hooks (02)      | user            |
| `staff-invitation`                                                    | `staff.invited`             | invitee         |
| `patient-registration-welcome`                                        | `patient.registered` (03)   | patient         |
| `appointment-confirmation`, `-rescheduled`, `-cancelled`, `-reminder` | 06                          | patient         |
| `lab-results-available`                                               | result released (07)        | patient         |
| `prescription-ready`                                                  | `dispense` ready (08)       | patient         |
| `discharge-instructions-available`                                    | `admission.discharged` (09) | patient         |
| `invoice-issued`, `payment-receipt`                                   | 10                          | patient         |
| `break-glass-alert` (in-app + email)                                  | `break_glass.granted` (02)  | hospital admins |
| `notification-delivery-failed` (in-app)                               | worker                      | hospital admins |

## 8. Tests required

- `templates.spec.ts`: every template renders subject/html/text; snapshot; HTML escapes `<script>`; a schema with forbidden keys fails (test helper scans for `diagnosis|result|medication|note` keys).
- `outbox-worker.spec.ts`: PENDING → SENT; transient failure → backoff schedule; 5 failures → FAILED + admin alert; concurrent workers don't double-send (SKIP LOCKED).
- `dedupe.spec.ts`: the same `dedupeKey` creates one row.
- `preferences.e2e-spec.ts`: disabled category → SKIPPED; ACCOUNT can't be disabled.
- `resend-webhook.e2e-spec.ts`: invalid signature → 401; delivered/bounced update status.
- `email-mode.spec.ts`: in `log` mode the Resend client is never constructed or called.

## 9. Acceptance criteria

- [ ] No domain module imports the Resend SDK. Only `ResendEmailProvider` does.
- [ ] All emails go through the outbox; none are sent inline in request handlers.
- [ ] `RESEND_WEBHOOK_SECRET` added to `.env.example` and the env docs.
- [ ] A local `pnpm --filter @nanak-flow/api email:preview` script renders all templates to `tmp/email-previews/*.html`.
