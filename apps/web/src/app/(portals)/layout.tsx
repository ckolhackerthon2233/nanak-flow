import { PortalShell } from '@/components/layout/portal-shell';

// TODO(auth): verify the Better Auth session here (and optimistically in src/proxy.ts)
// and redirect to /login when it is missing. The API enforces RBAC regardless.
export default function PortalsLayout({ children }: LayoutProps<'/'>) {
  return <PortalShell>{children}</PortalShell>;
}
