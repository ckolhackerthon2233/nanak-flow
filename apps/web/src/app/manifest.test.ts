import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from './manifest';

describe('web app manifest', () => {
  const m = manifest();

  it('meets Chrome’s installability requirements', () => {
    expect(m.name).toBeTruthy();
    expect(m.start_url).toBe('/');
    expect(m.display).toBe('standalone');
    const sizes = (m.icons ?? []).map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect((m.icons ?? []).some((i) => i.purpose === 'maskable')).toBe(true);
  });

  it('points only at icons that exist', () => {
    for (const icon of m.icons ?? []) {
      expect(existsSync(path.join(process.cwd(), 'public', icon.src))).toBe(true);
    }
  });

  it('keeps identifiers out of start and shortcut URLs', () => {
    const urls = [m.start_url, ...(m.shortcuts ?? []).map((s) => s.url)];
    expect(urls.some((u) => u?.includes('?'))).toBe(false);
  });
});
