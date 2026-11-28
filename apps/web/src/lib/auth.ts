import { PORTAL_ROLES, type Portal, type Role } from '@nanak-flow/shared';
import { publicEnv } from './env';

/**
 * Better Auth is mounted at `/api/auth/*` on the API origin, outside the
 * `/api/v1` REST prefix, so derive the origin from NEXT_PUBLIC_API_URL.
 */
export function authUrl(path: string, apiUrl: string = publicEnv.NEXT_PUBLIC_API_URL): string {
  return new URL(`/api/auth${path}`, new URL(apiUrl).origin).toString();
}

/** The first portal a role may use; where the user lands after signing in. */
export function portalForRole(role: Role): Portal | null {
  const portals = Object.keys(PORTAL_ROLES) as Portal[];
  return portals.find((portal) => (PORTAL_ROLES[portal] as readonly Role[]).includes(role)) ?? null;
}

export class SignInError extends Error {
  constructor(readonly status: number) {
    super(
      status === 401 || status === 400
        ? 'Incorrect email or password.'
        : status === 429
          ? 'Too many attempts. Wait a moment and try again.'
          : 'Sign-in failed. Try again later.',
    );
    this.name = 'SignInError';
  }
}

/** Email/password sign-in. On success the API sets the session cookie. */
export async function signInWithEmail(email: string, password: string): Promise<void> {
  const res = await fetch(authUrl('/sign-in/email'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new SignInError(res.status);
}

/**
 * Ends the session. Never throws: if the API is unreachable the caller still
 * sends the user to /login, and the session expires on its own.
 */
export async function signOut(): Promise<void> {
  try {
    await fetch(authUrl('/sign-out'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch {
    // Network error (API down or offline). Nothing more to do client-side.
  }
}
