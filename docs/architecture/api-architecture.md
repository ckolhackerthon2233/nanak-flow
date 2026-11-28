# API Architecture

NestJS application in `apps/api`. It listens on port `4000`, with the global prefix `/api/v1`, Swagger UI at `/api/docs`, and authentication at `/api/auth/*`.

## Source layout

```
apps/api/src/
├── main.ts                 Bootstrap: prefix, CORS, Swagger, global filter, shutdown hooks
├── app.module.ts           Root module
├── config/                 Zod env schema + typed config access; fails fast on invalid env
├── common/
│   ├── filters/            Global exception filter → standard error shape
│   ├── pipes/              ZodValidationPipe
│   ├── guards/             AuthGuard, PermissionsGuard
│   ├── decorators/         @CurrentUser(), @RequirePermissions(), @Public()
│   └── errors/             Typed domain errors (NotFound, Forbidden, Conflict, …)
├── prisma/                 PrismaModule (global) / PrismaService
├── health/                 GET /api/v1/health
├── notifications/
│   └── email/              EmailService, providers/{resend,log}.provider.ts, templates/
├── realtime/               Socket.IO gateway
└── modules/<feature>/      Domain modules
    ├── <feature>.module.ts
    ├── <feature>.controller.ts
    ├── <feature>.service.ts
    └── <feature>.schemas.ts   (re-exports or extends @nanak-flow/shared)
```

## Layer responsibilities

| Layer      | Does                                                                                                     | Does not                                 |
| ---------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Controller | Route, Swagger annotations, `ZodValidationPipe`, guards, map the result to a response                    | Business rules, Prisma calls             |
| Service    | Business rules, hospital scope, clinical-relationship checks, transactions, audit calls, emitting events | Know about HTTP request/response objects |
| Prisma     | Data access                                                                                              | —                                        |

Keep it simple: services use `PrismaService` directly. Add a repository layer only if a module's queries become complex enough to justify one.

## Request lifecycle

1. **Better Auth session** is resolved from the cookie.
2. **AuthGuard** (global) rejects unauthenticated requests unless the route has `@Public()`. It attaches `{ user, membership }` to the request, where the membership holds `hospitalId` and `role`.
3. **PermissionsGuard** checks `@RequirePermissions('patient:read')` against `ROLE_PERMISSIONS` from `@nanak-flow/shared`.
4. **ZodValidationPipe** validates the body, params and query.
5. **Service** applies hospital scope and the clinical-relationship check, then runs the operation and writes the audit log.
6. **Global exception filter** converts any thrown error into the standard error shape.

## REST conventions

| Concern         | Convention                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| Resources       | Plural nouns: `/patients`, `/patients/:id/allergies`, `/encounters/:id/notes`                                        |
| Methods         | `GET` read, `POST` create/action, `PATCH` partial update, `DELETE` only for non-clinical data (soft delete)          |
| Actions         | Sub-resource `POST` for state transitions: `POST /appointments/:id/check-in`, `POST /lab-orders/:id/verify`          |
| Pagination      | Cursor based: `?limit=20&cursor=<id>` → `{ data: [...], nextCursor: string \| null }`. Default limit 20, maximum 100 |
| Filtering       | Query parameters, validated by Zod: `?status=CHECKED_IN&departmentId=...`                                            |
| Single resource | `{ data: {...} }`                                                                                                    |
| IDs             | UUID strings                                                                                                         |
| Dates           | ISO 8601 UTC                                                                                                         |

## Status codes

| Code            | When                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------- |
| 200 / 201 / 204 | Success / created / no content                                                              |
| 400             | Validation failed (`VALIDATION_ERROR`)                                                      |
| 401             | Not authenticated (`UNAUTHENTICATED`)                                                       |
| 403             | Missing permission (`FORBIDDEN`) or no clinical relationship (`CARE_RELATIONSHIP_REQUIRED`) |
| 404             | Not found, **or** belongs to another hospital (never reveal that it exists)                 |
| 409             | Conflict: duplicate MRN, double-booked slot, insufficient stock                             |
| 422             | Business rule violated (e.g. dispensing a cancelled prescription)                           |
| 429             | Rate limited                                                                                |
| 500             | Unexpected error (`INTERNAL_ERROR`); no stack trace in production                           |

## Error shape

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "dateOfBirth", "message": "Invalid date" }]
  }
}
```

`details` is optional. Codes are `UPPER_SNAKE_CASE` constants defined in `common/errors`.

## Swagger

- Every controller has `@ApiTags`, and every route has `@ApiOperation` plus documented responses.
- Zod schemas are documented using explicit `@ApiBody` / `@ApiResponse` schemas (or a zod-to-openapi helper, if one is introduced).
- Cookie auth is declared via `addCookieAuth`.

## Realtime (Socket.IO)

| Item                     | Design                                                                                                                                                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gateway                  | `realtime/realtime.gateway.ts`, on the same port as HTTP                                                                                                                                                                                                                                    |
| Handshake                | Session cookie validated with Better Auth; the connection is refused if invalid                                                                                                                                                                                                             |
| Rooms                    | `hospital:<h>`, `hospital:<h>:department:<d>`, `hospital:<h>:ward:<w>`, `user:<id>` (helpers in `apps/api/src/realtime/realtime.events.ts`). Joined on the server from the membership, never chosen by the client. Payloads carry ids and status only, no PHI; clients refetch through REST |
| Events (server → client) | `queue.updated`, `lab.result.ready`, `bed.status.changed`, `prescription.created`, `notification.created`                                                                                                                                                                                   |
| Payloads                 | IDs and minimal metadata only; clients refetch through REST (which enforces access control)                                                                                                                                                                                                 |

Domain services publish through a `RealtimeService`. Controllers never emit directly.

## Testing

- **Unit:** services, with Prisma mocked only where real database access isn't the point.
- **E2E:** `test/*.e2e-spec.ts` with Supertest against a real test database. They cover success, 401, 403 and cross-hospital 404 for every protected resource.

See [backend prompt 13](../prompts/backend/13-api-integration-and-testing.md).
