# Backend 10 — Billing

## 1. Goal

Implement charge capture, invoices, and payments. Clinical events produce charges automatically, billing officers issue invoices and record payments, and financial records are append-only and reconcilable.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/database-design.md`
- `docs/architecture/security-and-access-control.md`
- Prompts `02`, `06`, `07`, `08`, `09`

## 3. Scope

**In**: service price list, `Charge` capture from events, `Invoice` + `InvoiceItem`, invoice lifecycle, `Payment` (cash/card/mobile/insurance), refunds as negative payments, receipts (PDF optional, HTML required), and daily cashier summary.
**Out**: insurance claims adjudication (store the insurer/policy reference only), online payment gateway (leave a `PaymentProvider` interface), and tax engines (single configurable tax rate per hospital, default 0).

## 4. Data model

All money is stored as **integer minor units** (`Int`, e.g. cents), with a `currency` (ISO 4217) per hospital. Never use floats.

```prisma
model ServicePrice {
  id          String   @id @default(uuid())
  hospitalId  String
  code        String                    // "CONSULT_GENERAL", "BED_DAY_GENERAL"
  name        String
  category    ChargeCategory
  priceMinor  Int
  isActive    Boolean  @default(true)
  @@unique([hospitalId, code])
}
enum ChargeCategory { CONSULTATION LAB PHARMACY BED_DAY PROCEDURE REGISTRATION OTHER }

model Charge {
  id           String       @id @default(uuid())
  hospitalId   String
  patientId    String
  encounterId  String?
  category     ChargeCategory
  description  String
  sourceType   String                   // "LAB_ORDER" | "DISPENSE" | "ENCOUNTER" | "BED_DAY" | "MANUAL"
  sourceId     String?
  quantity     Int          @default(1)
  unitPriceMinor Int
  totalMinor   Int                      // quantity * unit, may be negative for reversals
  status       ChargeStatus @default(UNBILLED)
  invoiceItemId String?     @unique
  createdById  String?
  createdAt    DateTime     @default(now()) @db.Timestamptz
  @@unique([sourceType, sourceId, category]) // idempotent capture
  @@index([hospitalId, patientId, status])
}
enum ChargeStatus { UNBILLED BILLED REVERSED }

model Invoice {
  id            String        @id @default(uuid())
  hospitalId    String
  patientId     String
  encounterId   String?
  number        String                   // "INV-<HOSP>-<YYYY>-<seq>", assigned at ISSUE
  status        InvoiceStatus @default(DRAFT)
  currency      String
  subtotalMinor Int           @default(0)
  discountMinor Int           @default(0)
  taxMinor      Int           @default(0)
  totalMinor    Int           @default(0)
  paidMinor     Int           @default(0)
  issuedAt      DateTime?     @db.Timestamptz
  dueAt         DateTime?     @db.Timestamptz
  voidedAt      DateTime?     @db.Timestamptz
  voidReason    String?
  insurerName   String?
  policyNumber  String?
  createdById   String
  createdAt     DateTime      @default(now()) @db.Timestamptz
  updatedAt     DateTime      @updatedAt @db.Timestamptz
  items         InvoiceItem[]
  payments      Payment[]
  @@unique([hospitalId, number])
  @@index([hospitalId, status, issuedAt])
  @@index([hospitalId, patientId])
}
enum InvoiceStatus { DRAFT ISSUED PARTIALLY_PAID PAID VOID }

model InvoiceItem {
  id          String  @id @default(uuid())
  invoiceId   String
  description String
  category    ChargeCategory
  quantity    Int
  unitPriceMinor Int
  totalMinor  Int
}

model Payment {
  id           String        @id @default(uuid())
  hospitalId   String
  invoiceId    String
  amountMinor  Int                        // negative = refund
  method       PaymentMethod
  reference    String?                    // card auth / mobile money ref
  receivedById String
  receivedAt   DateTime      @default(now()) @db.Timestamptz
  refundOfId   String?
  note         String?
  @@index([hospitalId, receivedAt])
}
enum PaymentMethod { CASH CARD MOBILE_MONEY BANK_TRANSFER INSURANCE }
```

## 5. API endpoints

| Method         | Path                            | Permission                    | Description                                                        |
| -------------- | ------------------------------- | ----------------------------- | ------------------------------------------------------------------ |
| GET/POST/PATCH | `/api/v1/billing/prices`        | `price:read` / `price:manage` | Price list                                                         |
| GET            | `/api/v1/patients/:id/charges`  | `charge:read`                 | Unbilled + billed charges                                          |
| POST           | `/api/v1/patients/:id/charges`  | `charge:create`               | Manual charge (reason required)                                    |
| POST           | `/api/v1/charges/:id/reverse`   | `charge:reverse`              | Creates a reversing charge (unbilled only, or via credit)          |
| POST           | `/api/v1/invoices`              | `invoice:create`              | Draft from a patient's unbilled charges (optionally per encounter) |
| GET            | `/api/v1/invoices`              | `invoice:read`                | Filter by status/date/patient                                      |
| GET            | `/api/v1/invoices/:id`          | `invoice:read`                | Detail with items + payments                                       |
| PATCH          | `/api/v1/invoices/:id`          | `invoice:update`              | DRAFT only: discount, insurer info                                 |
| POST           | `/api/v1/invoices/:id/issue`    | `invoice:issue`               | Assign number, lock items                                          |
| POST           | `/api/v1/invoices/:id/void`     | `invoice:void`                | Only if `paidMinor == 0`; reason required; charges → UNBILLED      |
| POST           | `/api/v1/invoices/:id/payments` | `payment:create`              | Record payment                                                     |
| POST           | `/api/v1/payments/:id/refund`   | `payment:refund`              | Negative payment linked by `refundOfId`                            |
| GET            | `/api/v1/invoices/:id/receipt`  | `invoice:read`                | HTML receipt                                                       |
| GET            | `/api/v1/billing/reports/daily` | `billing_report:read`         | Totals by method/cashier for a date                                |
| GET            | `/api/v1/me/invoices`           | `PATIENT`                     | Own invoices + receipts                                            |

## 6. Business rules & access control

- **Charge capture** via event listeners, idempotent on `(sourceType, sourceId, category)`:
  - `encounter.started` (OUTPATIENT/EMERGENCY) → consultation fee by department price code.
  - `lab_order.created` → test price; `lab_order.cancelled` → reversal.
  - `dispense.completed` → quantity × medication price; `dispense.returned` → negative charge.
  - Daily job at 00:05 hospital time → `BED_DAY` charge per ADMITTED admission, for the ward type price.
  - `admission.discharged` → final bed-day charge for the partial day (policy: charge if > 6 h), then notify billing.
- Invoice lifecycle: `DRAFT → ISSUED → PARTIALLY_PAID → PAID`, with `DRAFT|ISSUED → VOID` (only with no payments). PAID or partially paid invoices can't be voided. Use refunds plus a new invoice instead. Invalid → 409.
- Issued invoices are immutable. Corrections go through void + reissue, or a credit charge on a new invoice.
- **Payments are never updated or deleted**. Refunds are negative payments ≤ the original amount minus prior refunds. Recompute `paidMinor` and status in the same transaction as the payment insert.
- Overpayment → 400, unless `method == CASH` and `allowChange: true` (record the exact amount due; the change is not stored as payment).
- Invoice numbers are sequential per hospital per year, assigned at ISSUE inside a transaction (sequence table like MRN).
- Totals: `subtotal = Σ items`, `total = subtotal - discount + tax`. Discount > 10% requires `invoice:approve_discount` (HOSPITAL_ADMIN).
- Billing officers see demographics + charges/invoices only. **No diagnoses, notes, or results.** Invoice item descriptions must be generic for sensitive services (e.g. "Laboratory test", not "HIV viral load"): use `ServicePrice.name` / a `billingDescription` on LabTest.
- Patients see their own issued invoices (not drafts).

## 7. Audit & notifications

- Audit: `charge.created|reversed`, `invoice.created|issued|voided|discount_applied`, `payment.recorded|refunded`, `billing_report.viewed`.
- Email: `invoice-issued` (number, total, due date, portal link) and `payment-receipt` (amount, method, invoice number). **No line-item clinical detail.**
- Realtime: `invoice.paid` → `hospital:<id>:billing`.

## 8. Tests required

- `charge-capture.spec.ts`: each event produces exactly one charge; duplicate event → no duplicate; reversal on cancel/return.
- `invoice-lifecycle.e2e-spec.ts`: draft → issue (number assigned) → partial payment → paid; void with payments → 409; issued edit → 409.
- `payments.e2e-spec.ts`: overpayment → 400; refund ≤ paid; payment delete endpoint doesn't exist (route test).
- `invoice-number.spec.ts`: concurrent issues produce unique sequential numbers.
- `money.spec.ts`: no floats; totals with discount and tax round correctly (banker's rounding documented).
- `billing-access.e2e-spec.ts`: billing officer cannot access clinical endpoints; sensitive lab names not on invoice items.

## 9. Acceptance criteria

- [ ] All money is `Int` minor units end to end (shared `formatMoney` in `@nanak-flow/shared`).
- [ ] Payment and invoice history fully reconstructable from append-only records.
- [ ] Charge capture is idempotent and event-driven.
- [ ] `PaymentProvider` interface exists for a future gateway; no gateway SDK installed.
