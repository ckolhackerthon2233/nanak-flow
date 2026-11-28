# Frontend 01 — Design System

## 1. Goal

Establish the visual language and core shared components for every nanak-flow portal: calm, clinical, highly legible, accessible (WCAG 2.2 AA), and dense enough for data-heavy clinical work.

## 2. Read first

- `docs/prompts/00-project-context.md`
- `docs/architecture/technology-stack.md`
- `docs/architecture/security-and-access-control.md` (PHI handling rules)
- Existing `apps/web` setup: Tailwind v4 (`src/app/globals.css`), shadcn/ui (`components.json`), `src/app/providers.tsx`

The init already created the Next.js app, Tailwind, shadcn and the QueryClient provider. **Build on them — do not re-scaffold.**

## 3. Scope

**In:** design tokens, light/dark themes, typography, density, shadcn component installation, shared domain components in `src/components/shared/`, a `/design` dev-only showcase page.
**Out:** portal pages, the layout shell (02), API calls.

## 4. Routes & screens

| Route     | Purpose                                                                           |
| --------- | --------------------------------------------------------------------------------- |
| `/design` | Dev-only component gallery (return `notFound()` when `NODE_ENV === "production"`) |

## 5. Tokens (define as CSS variables in `globals.css` under `@theme`)

**Aesthetic:** neutral slate surfaces, one calm primary (teal/blue, e.g. `oklch(0.55 0.11 220)`), generous whitespace, 1px borders over heavy shadows, rounded `0.5rem`.

**Colour tokens:** `background`, `foreground`, `muted`, `card`, `border`, `ring`, `primary`, `secondary`, `destructive`, plus clinical semantic tokens:

| Token             | Meaning                               | Required non-colour cue                        |
| ----------------- | ------------------------------------- | ---------------------------------------------- |
| `status-critical` | Critical/panic values, severe allergy | `AlertOctagon` icon + "Critical" label, bold   |
| `status-abnormal` | Out-of-range, warnings                | `AlertTriangle` icon + "High"/"Low"/"Abnormal" |
| `status-normal`   | Within range, completed               | `CheckCircle2` icon + label                    |
| `status-pending`  | Awaiting result/action                | `Clock` icon + "Pending"                       |
| `status-info`     | Neutral information                   | `Info` icon                                    |

**Rule:** status must **never** be conveyed by colour alone; always icon + text. All foreground/background pairs ≥ 4.5:1 contrast (≥ 3:1 for large text and UI boundaries). Verify both themes.

**Typography:** Inter (or Geist) via `next/font`, with tabular numerals (`font-variant-numeric: tabular-nums`) for vitals, doses, lab values and money. Scale: `xs 12 / sm 14 / base 16 / lg 18 / xl 20 / 2xl 24 / 3xl 30`. Body text is never below 14px. Use monospace for MRNs/IDs.

**Density:** a `data-density="comfortable|compact"` attribute on `<html>`, stored in a Zustand store (persisting this UI preference to localStorage is allowed — it is not PHI). Compact reduces table row height (44→32px) and padding. Touch targets stay ≥ 24px, and ≥ 44px on touch devices.

**Motion:** Framer Motion only for subtle transitions (≤ 200ms fades/slides). Wrap with `MotionConfig reducedMotion="user"`. No decorative animation on clinical data.

## 6. Components

Install shadcn primitives: button, input, label, select, textarea, checkbox, radio-group, switch, dialog, alert-dialog, sheet, dropdown-menu, popover, command, tooltip, tabs, table, badge, card, skeleton, sonner, form, separator, avatar, scroll-area, calendar.

Shared components (`src/components/shared/`):

- **`DataTable`**: TanStack Table wrapper with server-side pagination/sorting/filtering props, column visibility, density-aware rows, sticky header, skeleton loading, `EmptyState` slot, row actions menu, keyboard row navigation.
- **`PatientBanner`**: name, age/sex, MRN (masked by default for roles without `patient:read_identifiers`), photo/avatar, and **allergies always visible**. Severe allergies use `status-critical` with icon. Shows "No known allergies" explicitly, or "Allergies not recorded" as an abnormal state. Shows a break-glass warning strip when the access is break-glass.
- **`StatusBadge`**: `variant: critical|abnormal|normal|pending|info`, icon + label are mandatory.
- **`EmptyState`**: icon, title, description, optional action.
- **`ErrorState`**: maps the API error shape `{ error: { code, message } }` to a friendly message with a retry action. Never renders raw stack traces.
- **`ConfirmDialog`**: AlertDialog for destructive or irreversible clinical actions. Optionally requires typing a confirmation word or a reason textarea.
- **`PageHeader`**: title, description, breadcrumbs, action slot.
- **`StatCard`**: label, value (tabular), delta, optional sparkline.
- **`Chart`**: a client-only ECharts wrapper (`dynamic(() => import(...), { ssr: false })`) that takes an `option`, themes from CSS tokens, resizes via ResizeObserver, disposes on unmount, and requires an `ariaLabel` plus an optional data-table fallback.
- **`Can`**: a placeholder that is wired up in 02.

## 7. Permissions

None at this layer. `PatientBanner` accepts a `canViewIdentifiers` prop rather than reading auth itself.

## 8. Tests

- Vitest + RTL: `StatusBadge` renders icon + text for every variant, `PatientBanner` always shows the allergy region, `ConfirmDialog` blocks confirm until the reason is entered, `DataTable` renders empty/loading states.
- `vitest-axe` (or `jest-axe`) checks on each shared component.
- Playwright: `/design` loads in light and dark themes with no axe violations.

## 9. Acceptance criteria

- [ ] Tokens defined for both themes; contrast verified ≥ AA
- [ ] Status colours always paired with icon + text
- [ ] Density toggle changes table row height
- [ ] All listed shared components exist, are typed, and are documented on `/design`
- [ ] Chart is client-only, accessible, and disposes correctly
- [ ] Reduced-motion respected
- [ ] `pnpm --filter @nanak-flow/web lint typecheck test build` pass
