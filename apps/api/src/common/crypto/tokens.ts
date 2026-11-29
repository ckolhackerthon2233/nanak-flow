import { createHash, randomBytes } from 'node:crypto';

/** A URL-safe random token with 256 bits of entropy. Never store or log it raw. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** SHA-256 hex digest; only this reaches the database. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
