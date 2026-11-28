export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapes a value for HTML. Every interpolated value in a template must go through this. */
export function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** Only http(s) links may be rendered as buttons; anything else is dropped. */
function safeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export interface LayoutInput {
  subject: string;
  heading: string;
  /** Plain-text paragraphs. They are escaped here; do not pass HTML. */
  paragraphs: string[];
  action?: { label: string; url: string };
  /** Shown in small print, e.g. "If you didn't request this, ignore this email." */
  footnote?: string;
}

/**
 * Shared layout for every email. Emails must never contain PHI: no diagnoses,
 * results, medications or record contents. Link to the portal instead.
 */
export function renderLayout({
  subject,
  heading,
  paragraphs,
  action,
  footnote,
}: LayoutInput): RenderedEmail {
  const url = action ? safeUrl(action.url) : null;

  const body = paragraphs
    .map((p) => `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(p)}</p>`)
    .join('');
  const button =
    action && url
      ? `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#0f766e;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;display:inline-block">${escapeHtml(action.label)}</a></p>`
      : '';
  const small = footnote
    ? `<p style="margin:24px 0 0;font-size:12px;color:#6b7280">${escapeHtml(footnote)}</p>`
    : '';

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111827"><table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px"><tr><td><h1 style="margin:0 0 24px;font-size:20px">${escapeHtml(heading)}</h1>${body}${button}${small}</td></tr></table><p style="text-align:center;font-size:12px;color:#9ca3af">Nanak Flow</p></body></html>`;

  const text = [
    heading,
    '',
    ...paragraphs.flatMap((p) => [p, '']),
    ...(action && url ? [`${action.label}: ${url}`, ''] : []),
    ...(footnote ? [footnote, ''] : []),
    'Nanak Flow',
  ].join('\n');

  return { subject, html, text };
}
