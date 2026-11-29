export interface OutgoingEmail {
  from: string;
  /** Where recipients' replies go. Omitted when not configured. */
  replyTo?: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
  /** Prevents duplicate sends when a job is retried. */
  idempotencyKey?: string;
  tags?: { name: string; value: string }[];
}

export interface SentEmail {
  /** Provider message id, kept for delivery tracking. */
  id: string;
}

/** Swappable transport. EmailService picks one based on EMAIL_DELIVERY_MODE. */
export interface EmailProvider {
  send(email: OutgoingEmail): Promise<SentEmail>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');
