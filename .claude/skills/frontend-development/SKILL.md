---
name: frontend-development
description: Build or change UI in nanak-flow — components, pages, styling, state, forms, data fetching, accessibility. Use whenever the task touches anything the user sees in the browser or app.
---

# Frontend development

## Before writing code

1. Check what the project already uses (`package.json`, existing components, styling approach). Follow it. Don't introduce a new library for something already solved in the repo.
2. The frontend is `apps/web` (`@nanak-flow/web`): **Next.js 16** App Router with Turbopack and `cacheComponents`, React 19, **Tailwind CSS 4**, **shadcn/ui on Base UI** (use the `render` prop, not `asChild`; for links styled as buttons use `buttonVariants()` on `next/link`), Lucide icons, **TanStack Query** for server data, **Zustand** for UI state only, **React Hook Form + Zod** (reuse schemas from `@nanak-flow/shared`), Framer Motion, ECharts (`components/charts/echart.tsx`), and `html5-qrcode`/`qrcode` (`components/qr`).
   - Portals live in `src/app/(portals)/<portal>` and are listed in `src/config/portals.ts`.
   - Call the API only through `src/lib/api-client.ts`, and use realtime only through `src/lib/socket.ts`.
   - The UI only hides what a role cannot use. The API enforces access. Never show PHI in a QR code or a URL.
3. Find an existing component that looks similar to what you need and copy its patterns (file layout, naming, props style).

## Structure

- One component per file, kebab-case filename with a PascalCase export (`patient-qr-code.tsx` exports `PatientQrCode`).
- Group by feature, not by type: `src/features/<feature>/{components,hooks,api,types}.ts`. Shared pieces go in `src/components/` and `src/lib/`.
- Keep components small. Once a component mixes data fetching, complex state, and a big layout, split it: data in a hook, UI in components.

## TypeScript

- `strict` mode on. No `any`: use `unknown` and narrow it.
- Type props explicitly. Derive types from API schemas instead of rewriting them by hand.

## State and data

- Server data: use a fetching library (TanStack Query or the framework's built-in loader). Don't hand-roll `useEffect` + `useState` fetches.
- Local UI state: `useState`/`useReducer`. Only reach for global state (Zustand/Context) when several distant components really need the same state.
- Always handle **loading, error, and empty** states, not just the happy path.
- All API calls go through a single client module (`src/lib/api.ts`) so the base URL, auth headers, and error handling live in one place.

## Forms

- Validate on the client for user experience, and assume the server validates too. Share schemas (e.g. Zod) between them where possible.
- Disable submit while a request is in flight, and show field-level errors.

## Accessibility (not optional)

- Use semantic elements: `<button>` for actions, `<a>` for navigation. Don't put click handlers on `div`s.
- Every input has a label. Every image has `alt` (empty `alt=""` if decorative).
- Everything must be usable by keyboard, with visible focus styles.
- Colour contrast must meet WCAG AA.

## Styling

- Mobile-first and responsive. Check narrow (375px) and wide layouts.
- Use design tokens or Tailwind theme values. Avoid magic hex codes and pixel values scattered through components.

## Performance

- Lazy-load routes and heavy components.
- Avoid premature `useMemo`/`useCallback`. Add them when a real re-render problem shows up.
- Optimise images (correct size, modern format, `loading="lazy"`).

## Done means

- Type-check and lint pass.
- Component tests exist for logic-heavy components (see the `testing` skill).
- You ran the app and looked at the change in a browser. If you couldn't, say so.
