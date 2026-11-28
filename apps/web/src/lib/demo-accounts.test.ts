import { describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS, demoPassword } from './demo-accounts';
import { portalForRole } from './auth';

describe('demoPassword', () => {
  it('is hidden in production even when set', () => {
    expect(demoPassword('production', 'NanakFlow@Demo2026')).toBeNull();
  });

  it('is hidden when not configured', () => {
    expect(demoPassword('development', undefined)).toBeNull();
    expect(demoPassword('development', '  ')).toBeNull();
  });

  it('is shown in development when configured', () => {
    expect(demoPassword('development', 'NanakFlow@Demo2026')).toBe('NanakFlow@Demo2026');
  });
});

describe('DEMO_ACCOUNTS', () => {
  it('uses the reserved .test domain and lands every account on a portal', () => {
    for (const account of DEMO_ACCOUNTS) {
      expect(account.email.endsWith('@demo.nanakflow.test')).toBe(true);
      expect(portalForRole(account.role)).not.toBeNull();
    }
  });
});
