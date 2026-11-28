# Frontend 03 — Admin Portal

## 1. Goal

Give hospital administrators (and super admins) tools to manage staff, roles, departments, wards and hospital settings, view operational analytics, and review audit logs.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md`, `docs/architecture/database-design.md`
- `docs/prompts/backend/02-authentication-and-rbac.md`, `backend/09-nursing-and-admissions.md` (wards/beds), `backend/12-audit-logging.md`
- Frontend 01, 02

## 3. Scope

**In:** dashboard, staff management, role assignment, departments, wards/beds configuration, hospital settings, audit log viewer.
**Out:** clinical data entry, billing configuration beyond the tariff list link, multi-hospital creation UI (SUPER_ADMIN only — stub as a read-only list for now).

## 4. Routes & screens

| Route                                   | Purpose                                                                       | Main components                                                                                                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`                                | Operational dashboard                                                         | `StatCard` ×4 (patients today, admissions, bed occupancy %, pending lab orders), `Chart`s: registrations per day (line), department load (bar), bed occupancy by ward (stacked bar) |
| `/admin/staff`                          | Staff list                                                                    | `DataTable` (name, email, roles, department, status, last login), filters by role/status                                                                                            |
| `/admin/staff/new`, `/admin/staff/[id]` | Invite/edit staff                                                             | `StaffForm` (RHF + Zod), role multi-select, department select, deactivate action                                                                                                    |
| `/admin/departments`                    | CRUD departments                                                              | `DataTable` + `Sheet` form                                                                                                                                                          |
| `/admin/wards`                          | Wards and beds                                                                | ward list, bed grid editor (add/remove beds, bed type)                                                                                                                              |
| `/admin/settings`                       | Hospital profile, timezone, MRN prefix, session timeout, notification toggles | settings form sections                                                                                                                                                              |
| `/admin/audit`                          | Audit log viewer                                                              | `DataTable` (time, actor, action, resource, patient ref, IP, break-glass flag), filters (actor, action, date range, patient, break-glass only), detail `Sheet`                      |

## 5. Data & API

- `GET /admin/dashboard/metrics?from&to` → `["admin","metrics",hospitalId,range]`
- `GET/POST /staff`, `GET/PATCH /staff/:id`, `POST /staff/:id/deactivate`, `POST /staff/:id/reactivate` → `["staff",...]`
- `GET /roles` (roles plus their permissions, read-only display)
- `GET/POST/PATCH/DELETE /departments`, `/wards`, `/wards/:id/beds`
- `GET/PATCH /hospitals/:id/settings`
- `GET /audit-logs?actorId&action&patientId&breakGlass&from&to&cursor`
- A staff invite triggers a Resend invitation email on the server. The UI only shows "Invitation sent".
- Invalidate the relevant list keys on mutation. Use optimistic updates only for simple toggles.

## 6. UX, states & accessibility

- Every list has loading skeleton, empty state ("No staff yet — invite your first team member") and error state with retry.
- Deactivating staff, removing beds, and deleting departments go through `ConfirmDialog` with the consequence spelled out. Block deleting a ward with occupied beds and explain why.
- An admin cannot remove their own `HOSPITAL_ADMIN` role (UI guard plus server guard).
- Charts include an `ariaLabel` and a "View as table" toggle.
- The audit log is read-only, and break-glass entries are highlighted with `StatusBadge variant="abnormal"` and an icon.
- Export audit log to CSV (server-generated). Confirm before exporting, since exports are themselves audited.

## 7. Permissions

- Portal requires `admin:access`.
- `staff:read|create|update|deactivate`, `department:manage`, `ward:manage`, `hospital:settings`, `audit:read`.
- HOSPITAL_ADMIN cannot see or assign SUPER_ADMIN.
- Admins do **not** get clinical record access by default. Patient names in audit logs appear only if they also hold `patient:read`. Otherwise show the opaque patient ID.

## 8. Tests

- Component: `StaffForm` validation (email, at least one role), audit filter state serialises into URL search params (non-PHI filters only).
- Playwright: invite staff → appears in list → deactivate with confirm → status changes. Also: audit log filtered to break-glass shows the flagged entries.

## 9. Acceptance criteria

- [ ] Dashboard metrics and charts render from the API, accessible and responsive
- [ ] Staff CRUD with role assignment and deactivation works
- [ ] Departments, wards and beds manageable, with safe-delete rules
- [ ] Settings persist (session timeout used by the 02 shell)
- [ ] Audit log filterable, read-only, break-glass highlighted
- [ ] Permission-gated actions hidden for users without rights
