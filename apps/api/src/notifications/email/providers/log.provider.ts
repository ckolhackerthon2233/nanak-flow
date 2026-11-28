import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { EmailProvider, OutgoingEmail, SentEmail } from './email-provider.js';

/** Default for development and tests: logs the email instead of sending it. Nothing leaves the machine. */
export class LogEmailProvider implements EmailProvider {
  private readonly logger = new Logger('Email');

  send(email: OutgoingEmail): Promise<SentEmail> {
    const id = `log_${randomUUID()}`;
    // Subject and recipient count only: bodies can contain one-time links.
    this.logger.log(`[log mode] ${id} "${email.subject}" to ${email.to.length} recipient(s)`);
    return Promise.resolve({ id });
  }
}
