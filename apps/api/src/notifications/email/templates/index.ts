import { type RenderedEmail, renderLayout } from './layout.js';

export { escapeHtml, type RenderedEmail } from './layout.js';

/**
 * Data each template needs. Keep it to identity and logistics only:
 * names, dates, hospital names and links. Never clinical details (no PHI).
 */
export interface EmailTemplateData {
  welcome: { name: string; hospitalName: string; loginUrl: string };
  'verify-email': { name: string; verifyUrl: string; expiresInMinutes: number };
  'password-reset': { name: string; resetUrl: string; expiresInMinutes: number };
  'appointment-confirmed': {
    name: string;
    hospitalName: string;
    /** Already formatted in the hospital's timezone, e.g. "Mon 2 Dec 2026, 10:30". */
    when: string;
    portalUrl: string;
  };
  'appointment-reminder': { name: string; hospitalName: string; when: string; portalUrl: string };
  'appointment-cancelled': { name: string; hospitalName: string; when: string; portalUrl: string };
  /** Sent by reception after registration. The link carries a single-use token. */
  'patient-invitation': {
    name: string;
    hospitalName: string;
    /** Hospital medical record number shown to the patient as their patient ID. */
    patientId: string;
    activateUrl: string;
    expiresInHours: number;
  };
  'account-activated': { name: string; hospitalName: string; loginUrl: string };
  /** Generic portal notification. `message` must not contain clinical details. */
  notification: { name: string; title: string; message: string; portalUrl: string };
  'hospital-update': {
    name: string;
    hospitalName: string;
    title: string;
    message: string;
    portalUrl?: string;
  };
}

export type EmailTemplateName = keyof EmailTemplateData;

type TemplateMap = { [K in EmailTemplateName]: (data: EmailTemplateData[K]) => RenderedEmail };

const templates: TemplateMap = {
  welcome: ({ name, hospitalName, loginUrl }) =>
    renderLayout({
      subject: `Welcome to ${hospitalName}`,
      heading: `Welcome, ${name}`,
      paragraphs: [`Your ${hospitalName} account is ready.`],
      action: { label: 'Sign in', url: loginUrl },
    }),

  'verify-email': ({ name, verifyUrl, expiresInMinutes }) =>
    renderLayout({
      subject: 'Verify your email address',
      heading: `Hi ${name}, please verify your email`,
      paragraphs: [`Confirm your email address. This link expires in ${expiresInMinutes} minutes.`],
      action: { label: 'Verify email', url: verifyUrl },
      footnote: "If you didn't create an account, you can ignore this email.",
    }),

  'password-reset': ({ name, resetUrl, expiresInMinutes }) =>
    renderLayout({
      subject: 'Reset your password',
      heading: `Hi ${name}`,
      paragraphs: [
        `We received a request to reset your password. This link expires in ${expiresInMinutes} minutes.`,
      ],
      action: { label: 'Reset password', url: resetUrl },
      footnote: "If you didn't request this, ignore this email. Your password won't change.",
    }),

  'appointment-confirmed': ({ name, hospitalName, when, portalUrl }) =>
    renderLayout({
      subject: `Appointment confirmed: ${when}`,
      heading: `Hi ${name}, your appointment is confirmed`,
      paragraphs: [`Your appointment at ${hospitalName} is booked for ${when}.`],
      action: { label: 'View in portal', url: portalUrl },
    }),

  'appointment-reminder': ({ name, hospitalName, when, portalUrl }) =>
    renderLayout({
      subject: `Reminder: appointment on ${when}`,
      heading: `Hi ${name}, this is a reminder`,
      paragraphs: [`You have an appointment at ${hospitalName} on ${when}.`],
      action: { label: 'View in portal', url: portalUrl },
    }),

  'appointment-cancelled': ({ name, hospitalName, when, portalUrl }) =>
    renderLayout({
      subject: `Appointment cancelled: ${when}`,
      heading: `Hi ${name}, your appointment was cancelled`,
      paragraphs: [
        `Your appointment at ${hospitalName} on ${when} has been cancelled.`,
        'You can book a new time in the portal.',
      ],
      action: { label: 'Open portal', url: portalUrl },
    }),

  'patient-invitation': ({ name, hospitalName, patientId, activateUrl, expiresInHours }) =>
    renderLayout({
      subject: `Activate your ${hospitalName} patient portal`,
      heading: `Welcome, ${name}`,
      paragraphs: [
        `You are registered at ${hospitalName}. Your patient ID is ${patientId}.`,
        `Set a password to open your patient portal, where you can see appointments, prescriptions and lab results and show your check-in QR code. This link works once and expires in ${expiresInHours} hours.`,
      ],
      action: { label: 'Activate account', url: activateUrl },
      footnote:
        "Hospital staff will never ask for your password. If you weren't expecting this email, contact the hospital.",
    }),

  'account-activated': ({ name, hospitalName, loginUrl }) =>
    renderLayout({
      subject: `Your ${hospitalName} patient portal is active`,
      heading: `You're all set, ${name}`,
      paragraphs: [`Your patient portal account at ${hospitalName} is now active.`],
      action: { label: 'Sign in', url: loginUrl },
      footnote: "If you didn't activate this account, contact the hospital straight away.",
    }),

  notification: ({ name, title, message, portalUrl }) =>
    renderLayout({
      subject: title,
      heading: title,
      paragraphs: [`Hi ${name},`, message, 'Sign in to the portal to see the details.'],
      action: { label: 'Open portal', url: portalUrl },
    }),

  'hospital-update': ({ name, hospitalName, title, message, portalUrl }) =>
    renderLayout({
      subject: `${hospitalName}: ${title}`,
      heading: title,
      paragraphs: [`Hi ${name},`, message],
      action: portalUrl ? { label: 'Open portal', url: portalUrl } : undefined,
    }),
};

export function renderEmail<K extends EmailTemplateName>(
  template: K,
  data: EmailTemplateData[K],
): RenderedEmail {
  return (templates[template] as (input: EmailTemplateData[K]) => RenderedEmail)(data);
}
