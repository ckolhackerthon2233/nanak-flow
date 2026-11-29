import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

type Strategy = 'ignore' | 'network' | 'cache-first';
type StrategyFor = (request: { method: string; url: string; mode?: string }, origin: string) => Strategy;

// Load public/sw.js in a sandbox and pull out its routing rule.
const source = readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
const sandbox = { self: { addEventListener: () => undefined }, URL };
vm.runInNewContext(`${source}\nthis.strategyFor = strategyFor;\nthis.precache = PRECACHE;`, sandbox);
const { strategyFor, precache } = sandbox as unknown as { strategyFor: StrategyFor; precache: string[] };

const origin = 'https://nanak.example';
const get = (p: string, mode = 'cors') => ({ method: 'GET', url: `${origin}${p}`, mode });

describe('service worker', () => {
  it('never touches API, auth or realtime traffic, so PHI is never cached', () => {
    expect(strategyFor(get('/api/v1/patients/me'), origin)).toBe('ignore');
    expect(strategyFor(get('/api/auth/get-session'), origin)).toBe('ignore');
    expect(strategyFor(get('/socket.io/?EIO=4'), origin)).toBe('ignore');
    expect(strategyFor(get('/api/v1/patients/me', 'navigate'), origin)).toBe('ignore');
  });

  it('fetches pages from the network (offline page only as a fallback)', () => {
    expect(strategyFor(get('/patient', 'navigate'), origin)).toBe('network');
    expect(strategyFor(get('/doctor#appointments', 'navigate'), origin)).toBe('network');
  });

  it('caches only hashed build assets and icons', () => {
    expect(strategyFor(get('/_next/static/chunks/app.js'), origin)).toBe('cache-first');
    expect(strategyFor(get('/icons/icon-192.png'), origin)).toBe('cache-first');
    expect(strategyFor(get('/patient'), origin)).toBe('ignore');
    expect(strategyFor(get('/_next/image?url=x'), origin)).toBe('ignore');
  });

  it('ignores writes and other origins', () => {
    expect(strategyFor({ method: 'POST', url: `${origin}/_next/static/x.js` }, origin)).toBe('ignore');
    expect(strategyFor({ method: 'GET', url: 'https://cdn.example/_next/static/a.js' }, origin)).toBe('ignore');
  });

  it('precaches no authenticated pages', () => {
    expect(precache).toContain('/offline');
    for (const url of precache) {
      expect(url === '/offline' || url.startsWith('/icons/')).toBe(true);
    }
  });
});
