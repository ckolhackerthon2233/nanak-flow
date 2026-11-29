# System Overview

## Purpose

Nanak Flow centralises patient identity and medical records for a hospital. Role-specific portals give each department the views and actions it needs. All of them read and write the same patient record, under strict access control.

## Goals

| Goal                    | How it is met                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| One patient, one record | Shared `Patient` entity with an MRN that is unique per hospital; every module references `patientId` |
| Least-privilege access  | RBAC + hospital scope + clinical relationship, denied by default                                     |
| Traceability            | Append-only audit log of every PHI access                                                            |
| Fast patient lookup     | QR cards carrying opaque tokens, plus search                                                         |
| Multi-hospital ready    | `hospitalId` on every tenant table; MVP seeds one hospital                                           |
| Incremental delivery    | Modular backend and feature-based frontend, built prompt by prompt                                   |

**Out of scope for the MVP:** cross-hospital patient linking, insurance claims integration, HL7/FHIR interfaces, offline mode. The architecture leaves room for all of these.

## Portals

| Portal     | Main capabilities                                                               | Reads                                    | Writes                                      |
| ---------- | ------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------- |
| Admin      | Staff and roles, departments, wards and beds, catalogs, audit review, analytics | All hospital data (aggregate), audit log | Users, memberships, configuration           |
| Reception  | Registration, search, QR issuance, appointments, check-in                       | Demographics, schedule                   | Patient, appointment, encounter (check-in)  |
| Doctor     | Queue, consultations, notes, diagnoses, orders, prescriptions                   | Full clinical record (care team only)    | Notes, diagnoses, lab orders, prescriptions |
| Nursing    | Ward board, admissions, vitals, medication administration                       | Clinical record for ward patients        | Vitals, nursing notes, administrations      |
| Laboratory | Work list, samples, results                                                     | Lab orders, minimal patient info         | Lab results                                 |
| Pharmacy   | Prescription queue, dispensing, stock                                           | Prescriptions, allergies                 | Dispenses, inventory                        |
| Billing    | Invoices, payments                                                              | Encounters, billable items               | Invoices, payments                          |
| Patient    | Own data, appointments, QR                                                      | Own record only                          | Own profile (limited), appointment requests |

## Monorepo layout

```
nanak-flow/
├── apps/
│   ├── web/                    Next.js (App Router)
│   │   └── src/
│   │       ├── app/
│   │       │   ├── (auth)/login/
│   │       │   ├── (portals)/{admin,reception,doctor,nursing,laboratory,pharmacy,billing,patient}/
│   │       │   └── scan/
│   │       ├── components/{ui,shared}/
│   │       ├── features/<feature>/{components,hooks,api,schemas}/
│   │       ├── lib/{api-client,query-client,utils,socket}.ts
│   │       └── stores/
│   └── api/                    NestJS
│       ├── prisma/             schema.prisma, migrations, seed
│       └── src/
│           ├── main.ts, app.module.ts
│           ├── config/         Zod-validated env
│           ├── common/         filters, pipes, guards, decorators
│           ├── prisma/         PrismaModule / PrismaService
│           ├── health/
│           ├── notifications/  email/ (EmailService, providers, templates)
│           ├── realtime/       Socket.IO gateway
│           └── modules/<feature>/
├── packages/
│   └── shared/                 @nanak-flow/shared
├── docs/
└── docker-compose.yml
```

## Runtime architecture

```mermaid
flowchart LR
  subgraph Client
    B[Browser<br/>Next.js web app]
  end

  subgraph API[NestJS API :4000]
    AUTH[Better Auth<br/>/api/auth/*]
    REST[REST controllers<br/>/api/v1/*]
    WS[Socket.IO gateway]
    SVC[Domain services<br/>RBAC + scope + care checks]
    AUD[Audit service]
    MAIL[EmailService]
  end

  DB[(PostgreSQL)]
  ST[(Supabase Storage<br/>private bucket)]
  RS[Resend]

  B -- HTTPS + session cookie --> AUTH
  B -- HTTPS + session cookie --> REST
  B <-- WebSocket --> WS
  REST --> SVC
  WS --> SVC
  SVC --> DB
  SVC --> AUD --> DB
  SVC --> MAIL --> RS
  SVC -- signed URLs --> ST
  B -- signed URL download --> ST
```

## Request flow (example: doctor opens a patient record)

```mermaid
sequenceDiagram
  participant W as Web
  participant A as API
  participant D as DB
  W->>A: GET /api/v1/patients/:id/record (cookie)
  A->>A: AuthGuard: resolve session → user + StaffMembership
  A->>A: PermissionsGuard: medical_record:read?
  A->>D: Load patient WHERE id AND hospitalId = membership.hospitalId
  A->>D: Check CareTeamAssignment / active Encounter
  alt allowed
    A->>D: Insert AuditLog (READ medical_record)
    A-->>W: 200 record
  else not on care team
    A-->>W: 403 CARE_RELATIONSHIP_REQUIRED (break-glass option)
  end
```

## Installable web app (PWA)

The web app can be installed from Chrome, Edge or Android ("Install app" in the top bar or the browser menu), and from iOS Safari via "Add to Home Screen". It is not a native app; there is no app-store build.

- `apps/web/src/app/manifest.ts` serves `/manifest.webmanifest` (standalone display, icons in `public/icons`).
- `apps/web/public/sw.js` is registered in production only (`components/pwa/pwa-setup.tsx`). It **never stores patient data**: `/api/*`, `/api/auth/*` and `/socket.io` are not intercepted, pages are always fetched from the network, and only hashed `/_next/static/*` assets, icons and the static `/offline` page are cached. When the network is down the user sees `/offline`.
- `sw.js` is served with `Cache-Control: no-cache` (see `next.config.ts`) so updates roll out on the next visit. Bump `CACHE` in `sw.js` when its caching rules change.
- Layouts are mobile-first: form controls are at least 40px tall with 16px text on small screens (so iOS doesn't zoom), and wide tables scroll horizontally.

## Shared package

`@nanak-flow/shared` is imported by both apps and contains:

- `ROLES`, `PERMISSIONS`, `ROLE_PERMISSIONS`: the single source of truth for RBAC
- Zod schemas for request bodies, so the same validation runs on client and server
- Shared TypeScript types and enums (encounter types, statuses)

It contains no runtime dependencies on Node or browser APIs.

## Related

- [technology-stack.md](technology-stack.md)
- [database-design.md](database-design.md)
- [api-architecture.md](api-architecture.md)
- [security-and-access-control.md](security-and-access-control.md)
