import { describe, expect, it } from 'vitest';
import { ageFrom, elapsedSince, toDateParam } from './format';

describe('format helpers', () => {
  it('builds a local YYYY-MM-DD date param', () => {
    expect(toDateParam(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('computes age around the birthday', () => {
    const now = new Date(2026, 10, 29);
    expect(ageFrom('1990-11-29', now)).toBe(36);
    expect(ageFrom('1990-11-30', now)).toBe(35);
  });
  it('formats elapsed time', () => {
    const now = new Date('2026-11-29T10:00:00Z');
    expect(elapsedSince('2026-11-29T09:55:00Z', now)).toBe('5 min');
    expect(elapsedSince('2026-11-29T08:40:00Z', now)).toBe('1 h 20 min');
    expect(elapsedSince('2026-11-29T08:00:00Z', now)).toBe('2 h');
  });
});
