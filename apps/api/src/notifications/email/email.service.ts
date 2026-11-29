import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/app-config.js';
import { EMAIL_PROVIDER, type EmailProvider, type SentEmail } from './providers/email-provider.js';
import { type EmailTemplateData, type EmailTemplateName, renderEmail } from './templates/index.js';

export interface SendTemplateOptions<K extends EmailTemplateName> {
  to: string | string[];
  template: K;
  data: EmailTemplateData[K];
  idempotencyKey?: string;
}

/**
 * The only way the API sends email. Feature code calls the event helpers
 * (or sendTemplate) and never talks to Resend directly.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async sendTemplate<K extends EmailTemplateName>({
    to,
    template,
    data,
    idempotencyKey,
  }: SendTemplateOptions<K>): Promise<SentEmail> {
    const recipients = Array.isArray(to) ? to : [to];
    if (recipients.length === 0) throw new Error('Email needs at least one recipient');

    const { subject, html, text } = renderEmail(template, data);
    try {
      return await this.provider.send({
        from: this.config.EMAIL_FROM,
        ...(this.config.EMAIL_REPLY_TO ? { replyTo: this.config.EMAIL_REPLY_TO } : {}),
        to: recipients,
        subject,
        html,
        text,
        idempotencyKey,
        tags: [{ name: 'template', value: template }],
      });
    } catch (error) {
      // Recipient addresses are not logged.
      this.logger.error(`Failed to send "${template}" email: ${(error as Error).message}`);
      throw error;
    }
  }

  // Notification events. Add new ones here so callers stay template-agnostic.

  sendWelcome(to: string, data: EmailTemplateData['welcome']) {
    return this.sendTemplate({ to, template: 'welcome', data });
  }

  sendEmailVerification(to: string, data: EmailTemplateData['verify-email']) {
    return this.sendTemplate({ to, template: 'verify-email', data });
  }

  sendPasswordReset(to: string, data: EmailTemplateData['password-reset']) {
    return this.sendTemplate({ to, template: 'password-reset', data });
  }

  sendAppointmentConfirmed(
    to: string,
    data: EmailTemplateData['appointment-confirmed'],
    appointmentId: string,
  ) {
    return this.sendTemplate({
      to,
      template: 'appointment-confirmed',
      data,
      idempotencyKey: `appointment-confirmed/${appointmentId}`,
    });
  }

  sendAppointmentReminder(
    to: string,
    data: EmailTemplateData['appointment-reminder'],
    appointmentId: string,
  ) {
    return this.sendTemplate({
      to,
      template: 'appointment-reminder',
      data,
      idempotencyKey: `appointment-reminder/${appointmentId}`,
    });
  }

  sendAppointmentCancelled(
    to: string,
    data: EmailTemplateData['appointment-cancelled'],
    appointmentId: string,
  ) {
    return this.sendTemplate({
      to,
      template: 'appointment-cancelled',
      data,
      idempotencyKey: `appointment-cancelled/${appointmentId}`,
    });
  }

  /** The activation URL holds a one-time token: never log the data passed here. */
  sendPatientInvitation(
    to: string,
    data: EmailTemplateData['patient-invitation'],
    invitationId: string,
  ) {
    return this.sendTemplate({
      to,
      template: 'patient-invitation',
      data,
      idempotencyKey: `patient-invitation/${invitationId}`,
    });
  }

  sendAccountActivated(to: string, data: EmailTemplateData['account-activated'], userId: string) {
    return this.sendTemplate({
      to,
      template: 'account-activated',
      data,
      idempotencyKey: `account-activated/${userId}`,
    });
  }

  sendNotification(to: string, data: EmailTemplateData['notification']) {
    return this.sendTemplate({ to, template: 'notification', data });
  }

  sendHospitalUpdate(to: string | string[], data: EmailTemplateData['hospital-update']) {
    return this.sendTemplate({ to, template: 'hospital-update', data });
  }
}
