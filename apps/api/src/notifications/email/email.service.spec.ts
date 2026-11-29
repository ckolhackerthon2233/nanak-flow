import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../config/app-config.js';
import { EmailService } from './email.service.js';
import type { EmailProvider } from './providers/email-provider.js';
import { renderEmail } from './templates/index.js';

const config = { EMAIL_FROM: 'Nanak Flow <no-reply@example.com>' } as AppConfig;

function setup() {
  const send = vi.fn<EmailProvider['send']>().mockResolvedValue({ id: 'msg_1' });
  return { send, service: new EmailService({ send }, config) };
}

describe('EmailService', () => {
  it('renders the template and sends from EMAIL_FROM', async () => {
    const { send, service } = setup();
    await expect(
      service.sendPasswordReset('a@example.com', {
        name: 'Asha',
        resetUrl: 'https://app.example.com/reset?token=abc',
        expiresInMinutes: 30,
      }),
    ).resolves.toEqual({ id: 'msg_1' });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: config.EMAIL_FROM,
        to: ['a@example.com'],
        subject: 'Reset your password',
        tags: [{ name: 'template', value: 'password-reset' }],
      }),
    );
  });

  it('sets replyTo only when EMAIL_REPLY_TO is configured', async () => {
    const withReply = vi.fn().mockResolvedValue({ id: 'msg_2' });
    const service = new EmailService({ send: withReply }, {
      ...config,
      EMAIL_REPLY_TO: 'support@example.com',
    } as AppConfig);
    await service.sendPasswordReset('a@example.com', {
      name: 'Asha',
      resetUrl: 'https://app.example.com/reset?token=abc',
      expiresInMinutes: 30,
    });
    expect(withReply).toHaveBeenCalledWith(expect.objectContaining({ replyTo: 'support@example.com' }));

    const { send: plain, service: noReply } = setup();
    await noReply.sendPasswordReset('a@example.com', {
      name: 'Asha',
      resetUrl: 'https://app.example.com/reset?token=abc',
      expiresInMinutes: 30,
    });
    expect(plain.mock.calls[0]?.[0]).not.toHaveProperty('replyTo');
  });

  it('uses an idempotency key for appointment emails', async () => {
    const { send, service } = setup();
    await service.sendAppointmentConfirmed(
      'a@example.com',
      {
        name: 'Asha',
        hospitalName: 'Demo',
        when: 'Mon 10:30',
        portalUrl: 'https://app.example.com',
      },
      'appt-1',
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: 'appointment-confirmed/appt-1' }),
    );
  });

  it('sends patient invitations with an idempotency key per invitation', async () => {
    const { send, service } = setup();
    await service.sendPatientInvitation(
      'p@example.com',
      {
        name: 'Ravi',
        hospitalName: 'Demo',
        patientId: 'MRN-000001',
        activateUrl: 'https://app.example.com/activate?token=tok',
        expiresInHours: 72,
      },
      'inv-1',
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Activate your Demo patient portal',
        idempotencyKey: 'patient-invitation/inv-1',
        tags: [{ name: 'template', value: 'patient-invitation' }],
      }),
    );
    const email = send.mock.calls[0]![0];
    expect(email.text).toContain('MRN-000001');
    expect(email.text).toContain('expires in 72 hours');
  });

  it('rethrows provider failures', async () => {
    const { send, service } = setup();
    send.mockRejectedValueOnce(new Error('rate limited'));
    await expect(
      service.sendHospitalUpdate([], { name: 'x', hospitalName: 'y', title: 't', message: 'm' }),
    ).rejects.toThrow(/recipient/);
    await expect(
      service.sendHospitalUpdate('a@example.com', {
        name: 'x',
        hospitalName: 'y',
        title: 't',
        message: 'm',
      }),
    ).rejects.toThrow('rate limited');
  });
});

describe('email templates', () => {
  it('escapes interpolated values', () => {
    const { html } = renderEmail('welcome', {
      name: '<script>alert(1)</script>',
      hospitalName: 'A & B',
      loginUrl: 'https://app.example.com/login',
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A &amp; B');
  });

  it('drops non-http links', () => {
    const { html, text } = renderEmail('welcome', {
      name: 'Asha',
      hospitalName: 'Demo',
      loginUrl: 'javascript:alert(1)',
    });
    expect(html).not.toContain('javascript:');
    expect(text).not.toContain('javascript:');
  });

  it('includes a plain-text version', () => {
    const { text } = renderEmail('verify-email', {
      name: 'Asha',
      verifyUrl: 'https://app.example.com/verify?t=1',
      expiresInMinutes: 15,
    });
    expect(text).toContain('Verify email: https://app.example.com/verify?t=1');
  });
});
