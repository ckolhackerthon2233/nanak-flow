# Frontend 09 — Billing Portal

## 1. Goal

Let billing officers turn clinical activity into accurate invoices, record payments, handle insurance/payer details, and see revenue analytics, without exposing unnecessary clinical detail.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/prompts/backend/10-billing.md`
- Frontend 01, 02, 11

## 3. Scope

**In:** billing dashboard, patient accounts, invoice list/detail, adding manual charges, discounts (with approval), payments (cash/card/mobile/insurance), refunds, receipts, tariff list (read), revenue analytics.
**Out:** live payment gateway integration (record payments only for the MVP), insurance claim submission (future), accounting exports beyond CSV.

## 4. Routes & screens

| Route                           | Purpose                   | Main components                                                                                                                                                                        |
| ------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/billing`                      | Dashboard                 | `StatCard`s (today's revenue, outstanding, invoices pending), `Chart`s (revenue by day, by department, payment-method split)                                                           |
| `/billing/invoices`             | Invoice list              | `DataTable` (number, patient, date, total, paid, balance, status: Draft/Issued/Partially paid/Paid/Void), filters                                                                      |
| `/billing/invoices/[invoiceId]` | Invoice detail            | line items (service code, description, qty, unit price, total), `AddChargeDialog`, `DiscountDialog`, `RecordPaymentDialog`, payment history, `Issue`/`Void` actions, print/PDF receipt |
| `/billing/patients/[patientId]` | Patient account           | `PatientBanner` (demographics only), payer/insurance info, invoices, balance                                                                                                           |
| `/billing/scan`                 | Scan QR → patient account | `QrScanner`                                                                                                                                                                            |
| `/billing/tariffs`              | Service price list        | read-only `DataTable`                                                                                                                                                                  |

## 5. Data & API

- `GET /billing/dashboard?from&to`
- `GET /invoices?status&patientId&from&to&cursor`, `GET /invoices/:id`
- `POST /invoices/:id/items`, `DELETE /invoices/:id/items/:itemId` (draft only), `POST /invoices/:id/discounts` `{ amount|percent, reason }`, `POST /invoices/:id/issue`, `POST /invoices/:id/void` `{ reason }`
- `POST /invoices/:id/payments` `{ method, amount, reference }`, `POST /payments/:id/refund` `{ amount, reason }`
- `GET /patients/:id/billing-account`, `GET /tariffs`
- Charges are created automatically from clinical events (consultation, lab order, dispense, bed days) on the server. The UI shows the source of each line item.
- Socket.IO: `invoice:updated` → invalidate the invoice/list.
- Store money as integer minor units. Format with `Intl.NumberFormat` using the hospital currency.

## 6. UX, states & accessibility

- Totals, balances and amounts use tabular numbers, right-aligned.
- An overpayment requires confirmation, or the payment is capped at the balance.
- Void and refund go through `ConfirmDialog` with a mandatory reason. Issued invoices are immutable apart from payments, credit notes and void.
- Discounts above a configured threshold show "Requires approval" and become pending until a user with `billing:approve_discount` approves them.
- Receipt print view: hospital header, invoice number, items, payments, balance. No diagnoses.
- Charts have table fallbacks and date-range presets (Today, 7d, 30d, Custom).

## 7. Permissions

- Portal requires `billing:access`.
- `invoice:read|create|issue|void`, `payment:record|refund`, `billing:approve_discount`, `billing:analytics`.
- Billing sees service names and codes needed for invoicing, but **no clinical notes, results or diagnoses** beyond what a line item names.

## 8. Tests

- Component: totals/discount/balance calculation in minor units (no floating-point errors); void requires a reason; payment cannot be negative.
- Playwright: patient consultation creates a charge → invoice issued → partial payment → status "Partially paid" → full payment → receipt prints.

## 9. Acceptance criteria

- [ ] Invoices reflect auto-generated charges with their source
- [ ] Payments, refunds, discounts and voids work with reasons and approval rules
- [ ] Money handled in minor units with correct currency formatting
- [ ] Dashboard analytics accurate and accessible
- [ ] No clinical detail exposed beyond invoicing needs
