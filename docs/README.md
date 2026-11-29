# Nanak Flow — Documentation

Nanak Flow is a hospital patient-records and access-management system: one shared patient identity and record store, used by several role-specific portals.

Read this file first, then read the documents that apply to your task.

## Index

### Architecture

| Document                                                                      | Contents                                                                |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [system-overview.md](architecture/system-overview.md)                         | Product scope, portals, monorepo layout, runtime diagram                |
| [technology-stack.md](architecture/technology-stack.md)                       | Every library, what it's for, and why it was chosen                     |
| [database-design.md](architecture/database-design.md)                         | Entities, relations, tenancy, conventions, ER diagram                   |
| [api-architecture.md](architecture/api-architecture.md)                       | NestJS layout, request lifecycle, REST conventions, errors, realtime    |
| [security-and-access-control.md](architecture/security-and-access-control.md) | Auth, RBAC, hospital scope, clinical relationship, QR, audit, PHI rules |

### Screenshots

[screenshots.md](screenshots.md) shows every portal, captured from a local run with synthetic data.

### Implementation prompts

Each prompt is self-contained and can be given to Claude Code on its own. Every prompt assumes [00-project-context.md](prompts/00-project-context.md).

**Backend** (`prompts/backend/`)

| #   | Prompt                                                                           |
| --- | -------------------------------------------------------------------------------- |
| 01  | [Project foundation](prompts/backend/01-project-foundation.md)                   |
| 02  | [Authentication and RBAC](prompts/backend/02-authentication-and-rbac.md)         |
| 03  | [Patient management](prompts/backend/03-patient-management.md)                   |
| 04  | [Patient identity and QR](prompts/backend/04-patient-identity-and-qr.md)         |
| 05  | [Medical records](prompts/backend/05-medical-records.md)                         |
| 06  | [Appointments and encounters](prompts/backend/06-appointments-and-encounters.md) |
| 07  | [Laboratory](prompts/backend/07-laboratory.md)                                   |
| 08  | [Pharmacy and prescriptions](prompts/backend/08-pharmacy-and-prescriptions.md)   |
| 09  | [Nursing and admissions](prompts/backend/09-nursing-and-admissions.md)           |
| 10  | [Billing](prompts/backend/10-billing.md)                                         |
| 11  | [Notifications and Resend](prompts/backend/11-notifications-and-resend.md)       |
| 12  | [Audit logging](prompts/backend/12-audit-logging.md)                             |
| 13  | [API integration and testing](prompts/backend/13-api-integration-and-testing.md) |

**Frontend** (`prompts/frontend/`)

| #   | Prompt                                                              |
| --- | ------------------------------------------------------------------- |
| 01  | [Design system](prompts/frontend/01-design-system.md)               |
| 02  | [Application layout](prompts/frontend/02-application-layout.md)     |
| 03  | [Admin portal](prompts/frontend/03-admin-portal.md)                 |
| 04  | [Reception portal](prompts/frontend/04-reception-portal.md)         |
| 05  | [Doctor portal](prompts/frontend/05-doctor-portal.md)               |
| 06  | [Nursing portal](prompts/frontend/06-nursing-portal.md)             |
| 07  | [Laboratory portal](prompts/frontend/07-laboratory-portal.md)       |
| 08  | [Pharmacy portal](prompts/frontend/08-pharmacy-portal.md)           |
| 09  | [Billing portal](prompts/frontend/09-billing-portal.md)             |
| 10  | [Patient portal](prompts/frontend/10-patient-portal.md)             |
| 11  | [QR scanner interface](prompts/frontend/11-qr-scanner-interface.md) |

### Deployment

| Document                                                        | Contents                                                   |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| [environment-variables.md](deployment/environment-variables.md) | Every variable, where it's used, and whether it's required |
| [local-development.md](deployment/local-development.md)         | Setting up and running the project locally                 |
| [deployment-guide.md](deployment/deployment-guide.md)           | Hosting, release process, production checklist             |
| [free-tier-demo.md](deployment/free-tier-demo.md)               | Demo hosting on Vercel + Render + Neon free tiers          |

## Recommended implementation order

Each portal is built after the backend modules it depends on. Steps on the same row can run in parallel.

| Step | Backend                                           | Frontend                                                  |
| ---- | ------------------------------------------------- | --------------------------------------------------------- |
| 1    | 01 Project foundation                             | 01 Design system                                          |
| 2    | 02 Authentication and RBAC                        | 02 Application layout (login, portal shell, role routing) |
| 3    | 12 Audit logging (needed before any PHI endpoint) | —                                                         |
| 4    | 03 Patient management                             | —                                                         |
| 5    | 04 Patient identity and QR                        | 04 Reception portal, 11 QR scanner interface              |
| 6    | 06 Appointments and encounters                    | —                                                         |
| 7    | 05 Medical records                                | 05 Doctor portal                                          |
| 8    | 07 Laboratory                                     | 07 Laboratory portal                                      |
| 9    | 08 Pharmacy and prescriptions                     | 08 Pharmacy portal                                        |
| 10   | 09 Nursing and admissions                         | 06 Nursing portal                                         |
| 11   | 10 Billing                                        | 09 Billing portal                                         |
| 12   | 11 Notifications and Resend                       | 10 Patient portal                                         |
| 13   | —                                                 | 03 Admin portal (users, departments, wards, audit viewer) |
| 14   | 13 API integration and testing                    | —                                                         |

Audit logging (backend 12) moves up to step 3 because every patient-data endpoint must write audit events from the start. Notifications can be wired in earlier: the `EmailService` already exists from initialization, in `log` mode.

## How to use a prompt with Claude Code

1. Start a fresh session in the repository root. `CLAUDE.md` is loaded automatically.
2. Ask Claude to implement the prompt:
   ```
   Implement docs/prompts/backend/03-patient-management.md.
   Read docs/prompts/00-project-context.md and the architecture docs it references first.
   ```
3. Claude should list the plan and any open questions before writing code.
4. Implement one prompt per branch (`feat/backend-03-patient-management`) and one PR per prompt.
5. A prompt is done only when it meets its acceptance criteria and the [definition of done](prompts/00-project-context.md#definition-of-done).
6. If the implementation changes an architectural decision, update the matching `architecture/` document in the same PR.
