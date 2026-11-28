---
name: testing
description: Write, run, or fix tests for nanak-flow (frontend and backend) — unit, integration, component, and end-to-end. Use when adding features, fixing bugs, or when tests fail.
---

# Testing

## Defaults

- Unit/integration: **Vitest** in both apps. API unit tests sit next to the code (`*.spec.ts`); API e2e tests are in `apps/api/test` (`pnpm --filter @nanak-flow/api test:e2e`).
- React components: **React Testing Library**.
- API integration: **Supertest** against the Nest app, using a real test database (not mocks) once the database is involved.
- Always test the security paths: a missing permission returns 403, another hospital's resource returns 404, and responses and logs contain no PHI.
- End-to-end: **Playwright**, covering critical user flows only.

## What to test

- **Bug fixes**: write a failing test that reproduces the bug _first_, then fix it.
- **Services/business logic**: unit-test the rules and edge cases (empty input, boundaries, permission denied).
- **Endpoints**: one success case plus the main failures (invalid input → 400, no auth → 401, someone else's record → 403/404).
- **Components**: test behaviour the user sees ("clicking Save shows a success message"), not implementation details or internal state.

## How

- Arrange / Act / Assert, with one behaviour per test and a name that describes it: `it("rejects a task without a title")`.
- Tests must be independent and runnable in any order. Reset database state between tests.
- Only mock what you don't own (third-party APIs, email, payments). Don't mock your own database layer in integration tests.
- Query components by role/label (`getByRole("button", { name: /save/i })`), not by CSS class or test ID unless there's no other way.

## Rules

- Never delete, skip, or weaken a failing test just to make it pass. Fix the code, or explain why the test itself is wrong.
- Run the relevant tests before calling work done, and report the real result, including failures.
