import { Resend } from 'resend';
import type { EmailProvider, OutgoingEmail, SentEmail } from './email-provider.js';

export class EmailDeliveryError extends Error {
  constructor(
    message: string,
    readonly providerCode?: string,
  ) {
    super(message);
    this.name = 'EmailDeliveryError';
  }
}

/** Sends through Resend. Only used when EMAIL_DELIVERY_MODE=resend. */
export class ResendEmailProvider implements EmailProvider {
  private readonly client: Resend;

  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }

  async send(email: OutgoingEmail): Promise<SentEmail> {
    const { data, error } = await this.client.emails.send(
      {
        from: email.from,
        to: email.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
        tags: email.tags,
        ...(email.replyTo ? { replyTo: email.replyTo } : {}),
      },
      email.idempotencyKey ? { idempotencyKey: email.idempotencyKey } : undefined,
    );

    if (error || !data) {
      throw new EmailDeliveryError(error?.message ?? 'Resend returned no data', error?.name);
    }
    return { id: data.id };
  }
}
