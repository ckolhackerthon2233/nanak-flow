import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/nanak_flow',
  CORS_ORIGINS: 'http://localhost:3000',
  APP_WEB_URL: 'http://localhost:3000',
  EMAIL_FROM: 'Nanak Flow <no-reply@example.com>',
};

describe('validateEnv', () => {
  it('applies defaults', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.EMAIL_DELIVERY_MODE).toBe('log');
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000']);
  });

  it('fails with a clear message when DATABASE_URL is missing', () => {
    const { DATABASE_URL: _omit, ...rest } = base;
    expect(() => validateEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('requires a Resend key only in resend mode', () => {
    expect(() => validateEnv({ ...base, EMAIL_DELIVERY_MODE: 'resend' })).toThrow(/RESEND_API_KEY/);
    const env = validateEnv({ ...base, EMAIL_DELIVERY_MODE: 'resend', RESEND_API_KEY: 're_test' });
    expect(env.RESEND_API_KEY).toBe('re_test');
  });

  it('requires BETTER_AUTH_SECRET in production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(/BETTER_AUTH_SECRET/);
    const env = validateEnv({
      ...base,
      NODE_ENV: 'production',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
    });
    expect(env.BETTER_AUTH_SECRET).toHaveLength(32);
  });

  it('accepts an optional reply-to address and rejects invalid ones', () => {
    expect(validateEnv(base).EMAIL_REPLY_TO).toBeUndefined();
    expect(validateEnv({ ...base, EMAIL_REPLY_TO: '' }).EMAIL_REPLY_TO).toBeUndefined();
    expect(validateEnv({ ...base, EMAIL_REPLY_TO: 'support@example.com' }).EMAIL_REPLY_TO).toBe(
      'support@example.com',
    );
    expect(() => validateEnv({ ...base, EMAIL_REPLY_TO: 'not-an-email' })).toThrow(/EMAIL_REPLY_TO/);
  });

  it('treats empty optional values as unset', () => {
    const env = validateEnv({ ...base, RESEND_API_KEY: '', SUPABASE_URL: '' });
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.SUPABASE_URL).toBeUndefined();
  });
});
