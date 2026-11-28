import { z } from 'zod';

export const idSchema = z.uuid();

/** Cursor pagination used by every list endpoint. */
export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface Paginated<T> {
  data: T[];
  nextCursor: string | null;
}

/** The single error shape the API returns. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

/**
 * A QR payload holds only an opaque, revocable token, never patient data.
 * Format: `nanakflow:p:<base64url token of at least 128 bits>`.
 */
export const QR_PAYLOAD_PREFIX = 'nanakflow:p:';
export const qrPayloadSchema = z
  .string()
  .regex(/^nanakflow:p:[A-Za-z0-9_-]{22,128}$/, 'Not a Nanak Flow patient QR code');

/** Returns the opaque token from a scanned payload, or null if it isn't one of ours. */
export function parseQrToken(payload: string): string | null {
  const result = qrPayloadSchema.safeParse(payload.trim());
  return result.success ? result.data.slice(QR_PAYLOAD_PREFIX.length) : null;
}
