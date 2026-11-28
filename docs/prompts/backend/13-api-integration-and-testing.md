# Backend 13 — API Integration and Testing

## 1. Goal

Harden the API as a whole: a consistent OpenAPI contract, a generated typed client for the frontend, realtime contract, a cross-module end-to-end test suite covering the core hospital journeys, and CI quality gates.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/api-architecture.md`
- `docs/architecture/security-and-access-control.md`
- `docs/deployment/local-development.md`
- All previous backend prompts (this one integrates them)

## 3. Scope

**In**: OpenAPI completeness and generation, a typed client package, Socket.IO event contract in `@nanak-flow/shared`, test infrastructure (Testcontainers Postgres, factories, auth helpers), journey E2E tests, security tests, CI workflow, and coverage thresholds.
**Out**: load testing (document a k6 plan as a follow-up) and frontend E2E (Playwright lives in the web prompts).

## 4. Contract and client

- Every controller has `@ApiTags`, every route has `@ApiOperation`, and request/response schemas come from Zod via `nestjs-zod` (or `zod-to-openapi`) so OpenAPI is generated from the **same** schemas used for validation. No hand-written duplicate DTOs.
- Document the standard error response `{ error: { code, message, details } }` on every route (shared decorator `@ApiStandardErrors()`).
- Script `pnpm --filter @nanak-flow/api openapi:generate` writes `apps/api/openapi.json` (committed). CI fails if it's out of date (`git diff --exit-code`).
- Generate a typed client into `packages/api-client` using `openapi-typescript` + `openapi-fetch` (lightweight, no runtime codegen bloat). The web app's `src/lib/api.ts` wraps it with credentials and error normalisation.
- Realtime: define event names and payload Zod schemas in `packages/shared/src/realtime.ts` (`RealtimeEvents`), and use them in both the gateway and the web client. Payloads carry IDs and minimal display fields, never clinical detail. Clients refetch via REST.

## 5. Test infrastructure

| Piece      | Implementation                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DB         | `@testcontainers/postgresql` per test run; run `prisma migrate deploy`; truncate tables (except `audit_logs` via a privileged connection) between test files |
| App        | `createTestApp()` boots the Nest app with `EMAIL_DELIVERY_MODE=log`, a fake storage provider, and a fake clock (`@sinonjs/fake-timers`) where needed         |
| Factories  | `test/factories/*.ts` (hospital, staffUser(role), patient, encounter, labOrder, prescription, admission, invoice) with sensible defaults                     |
| Auth       | `loginAs(role, { hospital, wards? })` returns an agent with the session cookie                                                                               |
| Assertions | `expectError(res, status, code)`, `expectAudited(action, { patientId })`                                                                                     |

Unit tests: Vitest or Jest (whatever 01 chose). E2E: Supertest. Keep E2E files under `apps/api/test/e2e/`.

## 6. Journey E2E tests (required)

1. **Outpatient visit**: receptionist registers patient → issues QR → books appointment → patient checks in → doctor scans QR (resolve) → starts encounter → records vitals + diagnosis + signed note → orders lab test → lab collects/results/verifies → doctor prescribes → pharmacist dispenses → encounter closes → billing invoice drafted with consultation + lab + pharmacy charges → issued → paid → patient portal shows the appointment history, released results, invoice, and access report.
2. **Inpatient stay**: ED encounter (triage) → admission → bed assignment → MAR generated → nurse administers / not-given → transfer to another ward → discharge summary signed → discharge → bed CLEANING, QR wristband revoked, bed-day charges present.
3. **Critical lab value**: STAT order → critical result → orderer notified (realtime) → no acknowledgement → escalation → acknowledgement stops it.
4. **Break-glass**: unrelated doctor denied → break-glass with reason → access granted + admin alerted → expires → denied again; all steps audited.
5. **Email pipeline**: appointment booking creates a PENDING notification → worker sends in log mode → status SENT; content has no PHI.

## 7. Security tests (required)

- **Route inventory**: enumerate all Nest routes and assert each has `@Public()` or `@RequirePermissions()`.
- **Role matrix**: a table-driven test of (role × representative endpoint) → expected status, generated from the role → permission map in `@nanak-flow/shared`.
- **Tenant isolation**: create two hospitals. For every GET-by-id endpoint, a hospital-A user requesting a hospital-B resource gets 404.
- **IDOR**: a patient user cannot access another patient's `/me`-style or ID-based resources.
- **Input**: oversized bodies (>1 MB) → 413; unknown fields stripped or rejected (decide and document); SQL/HTML injection strings stored inertly and escaped in emails.
- **QR**: PHI never in the payload; enumeration responses identical.
- **Headers**: Helmet headers present; CORS rejects unknown origins.

## 8. CI quality gates

Create `.github/workflows/ci.yml` (if missing):

- `pnpm install --frozen-lockfile`
- `pnpm lint`, `pnpm typecheck`, `pnpm build`
- `pnpm --filter @nanak-flow/api test` (unit) and `pnpm --filter @nanak-flow/api test:e2e` (Testcontainers, using Docker on the runner)
- OpenAPI drift check
- Coverage thresholds: services ≥ 80% lines, overall ≥ 70%
- No secrets in the repo (`gitleaks` action)

## 9. Acceptance criteria

- [ ] `openapi.json` is generated from the Zod schemas, committed, and drift-checked.
- [ ] `packages/api-client` builds, and the web app consumes it.
- [ ] Realtime events typed in `@nanak-flow/shared` and used on both sides.
- [ ] All five journey tests and all security tests pass locally and in CI.
- [ ] `docs/architecture/api-architecture.md` and `docs/deployment/local-development.md` updated with the test commands.
