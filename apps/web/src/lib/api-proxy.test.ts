import { describe, expect, it } from 'vitest';
import { apiProxyRewrites } from './api-proxy';

describe('apiProxyRewrites', () => {
  it('is disabled when no origin is set', () => {
    expect(apiProxyRewrites(undefined)).toEqual([]);
    expect(apiProxyRewrites('  ')).toEqual([]);
  });

  it('forwards the REST and auth paths to the API origin', () => {
    expect(apiProxyRewrites('https://api.example.com/')).toEqual([
      { source: '/api/v1/:path*', destination: 'https://api.example.com/api/v1/:path*' },
      { source: '/api/auth/:path*', destination: 'https://api.example.com/api/auth/:path*' },
    ]);
  });

  it('rejects plain http outside localhost', () => {
    expect(() => apiProxyRewrites('http://api.example.com')).toThrow(/https/);
    expect(apiProxyRewrites('http://localhost:4000')).toHaveLength(2);
  });
});
