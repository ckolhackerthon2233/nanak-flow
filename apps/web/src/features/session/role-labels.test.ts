import { describe, expect, it } from 'vitest';
import { initials } from './role-labels';

describe('initials', () => {
  it('uses first and last name', () => {
    expect(initials('Amara Grace Okafor')).toBe('AO');
  });
  it('handles a single name and blanks', () => {
    expect(initials('  priya ')).toBe('P');
    expect(initials('')).toBe('?');
  });
});
