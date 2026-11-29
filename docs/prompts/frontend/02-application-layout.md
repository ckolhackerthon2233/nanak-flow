# Frontend 02 — Application Layout, Auth Shell & Permissions

## 1. Goal

Build the authenticated portal shell shared by every role: login, session handling, role-aware navigation, hospital context, global patient search, command palette, notifications, and the client-side permission helpers.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/security-and-access-control.md`, `docs/architecture/api-architecture.md`
- `docs/prompts/backend/02-authentication-and-rbac.md`, `backend/11-notifications-and-resend.md`
- `docs/prompts/frontend/01-design-system.md`

## 3. Scope

**In:** `(auth)/login`, forgot/reset password screens, `(portals)/layout.tsx` shell, sidebar, top bar, hospital switcher, patient search, command palette, notification bell (Socket.IO), session timeout/auto-lock, `usePermission`/`<Can>`, `api-client.ts`, `socket.ts`, route guards, and the `403`/`404`/error pages.
**Out:** portal-specific content (03–10).

## 4. Routes & screens

| Route                                 | Purpose                                                | Main components                                                 |
| ------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------- |
| `/login`                              | Email + password sign-in (Better Auth)                 | `LoginForm` (RHF + Zod `loginSchema` from `@nanak-flow/shared`) |
| `/forgot-password`, `/reset-password` | Recovery (email sent via Resend on the server)         | `ForgotPasswordForm`, `ResetPasswordForm`                       |
| `/`                                   | Redirects to the user's default portal by primary role | server redirect                                                 |
| `/(portals)/<portal>/*`               | Shell wrapping every portal                            | `PortalShell`, `AppSidebar`, `TopBar`                           |
| `/forbidden`                          | Shown when a role lacks access                         | `EmptyState`                                                    |

Default portal by role: SUPER_ADMIN/HOSPITAL_ADMIN→`/admin`, RECEPTIONIST→`/reception`, DOCTOR→`/doctor`, NURSE→`/nursing`, LAB_TECHNICIAN→`/laboratory`, PHARMACIST→`/pharmacy`, BILLING_OFFICER→`/billing`, PATIENT→`/patient`.

**Shell:**

- **Sidebar** (collapsible, a `Sheet` on mobile): every portal has its own menu, defined in `src/config/portal-menus.ts` (`PORTAL_MENUS`). Items link to a route or to a `Panel` id on the portal page (`/doctor#appointments`), and never carry identifiers or query strings. Items with a `permission` are filtered by `menuFor(portal, permissions)` (for example, the `/scan` item in the doctor and pharmacy menus needs `patient_qr:scan`). Users who can open several portals also get a portal switcher.
- **TopBar**: hospital context switcher (**hidden when the user has only one hospital**; changing it clears the query cache and reloads data), global patient search (`⌘/Ctrl+K` opens the command palette with a patient search group and nav actions), notification bell, theme/density toggles, user menu (profile, sign out).
- **Patient search**: debounced (300ms) and requires ≥ 2 characters. Results show name, age/sex, partially masked MRN, and DOB year. Selecting a result navigates to `/<portal>/patients/[patientId]` (an opaque UUID — never a name or MRN in the URL). Searches are audited on the server.

## 5. Data & API

- `src/lib/api-client.ts`: a `fetch` wrapper with base `NEXT_PUBLIC_API_URL`, `credentials: "include"`, an `X-Hospital-Id` header from the hospital store, and JSON parsing. It throws a typed `ApiError` from `{ error: { code, message, details } }`. A 401 triggers a session-expired flow; a 403 shows a toast and does not log the user out.
- Auth: Better Auth client (`createAuthClient({ baseURL: NEXT_PUBLIC_AUTH_URL })`) with httpOnly cookies. **No tokens in localStorage.**
- `GET /me` → `{ user, roles, permissions, hospitals, activeHospitalId }`, query key `["me"]`, `staleTime` 5 min.
- `GET /patients/search?q=` → key `["patients","search",hospitalId,q]`, `gcTime` short (60s).
- `GET /notifications?cursor=`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`.
- Socket.IO (`src/lib/socket.ts`): connects to `NEXT_PUBLIC_SOCKET_URL` with credentials after login and disconnects on logout. Events: `notification:new` (adds to the cache plus a toast), `session:revoked` (force logout).
- **Logout**: call sign-out, `queryClient.clear()`, reset Zustand stores, disconnect the socket, `router.replace("/login")`.

## 6. UX, states & accessibility

- Skip-to-content link, landmarks (`nav`, `header`, `main`), visible focus, an `aria-current` nav state.
- **Session timeout**: after 15 minutes idle on staff roles (configurable), show a 60-second countdown dialog ("Stay signed in"), then auto-lock. The lock screen hides all PHI behind a blur and requires a password to resume. Patients get a longer timeout.
- Loading: shell skeleton while `/me` loads. Errors on `/me` go to login.
- The route guard (`middleware.ts`) redirects unauthenticated users to `/login?next=` (validated as same-origin relative paths only).
- Never log PHI to the console. Strip query/search text from any analytics.

## 7. Permissions

- `usePermission(perm | perm[], { any?: boolean })` reads `["me"]`. `<Can perm="patient:create">…</Can>` uses it.
- Each portal `layout.tsx` checks the required role/permission and renders `/forbidden` content otherwise.
- **UI hiding is a convenience only. The API enforces every permission.**

## 8. Tests

- Unit: `usePermission`, nav filtering, `api-client` error mapping, logout clears the cache.
- Component: `LoginForm` validation; hospital switcher hidden with one hospital.
- Playwright: login → land on role portal → `⌘K` search patient → open patient → sign out → back button doesn't show cached PHI. Also: idle timeout lock screen appears (use a short test timeout).

## 9. Acceptance criteria

- [ ] Login/logout/recovery work against the API; cookies are httpOnly; nothing sensitive in localStorage
- [ ] Sidebar items reflect permissions; multi-role portal switch works
- [ ] Hospital switcher hidden for single-hospital users; switching clears the cache
- [ ] Command palette patient search works by keyboard alone
- [ ] Real-time notifications appear; mark-as-read works
- [ ] Idle auto-lock works for staff
- [ ] No PHI in URLs, logs or persistent storage
