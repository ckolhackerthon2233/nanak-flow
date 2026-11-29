/**
 * Optional same-origin proxy for hosted demos (web on Vercel, API on another host).
 * When API_PROXY_ORIGIN is set at build time, the web app forwards the REST and
 * Better Auth paths to the API, so the session cookie is first-party to the web
 * domain and isn't blocked as a third-party cookie. Point NEXT_PUBLIC_API_URL at
 * the web origin (`https://<web>/api/v1`) when using it.
 */
export function apiProxyRewrites(origin: string | undefined) {
  const target = origin?.trim().replace(/\/+$/, '');
  if (!target) return [];
  const url = new URL(target);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') {
    throw new Error('API_PROXY_ORIGIN must use https');
  }
  return ['/api/v1/:path*', '/api/auth/:path*'].map((source) => ({
    source,
    destination: `${url.origin}${source}`,
  }));
}
