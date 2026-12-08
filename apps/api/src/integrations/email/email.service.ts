import { Injectable, Logger } from '@nestjs/common';
import { emailProvider, env } from '../../configuration/env';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** "CareShelf <hello@x.com>" -> { name, email } */
function parseFrom(from: string) {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1] || 'CareShelf', email: m[2] } : { name: 'CareShelf', email: from.trim() };
}

/**
 * Sends email through Brevo or Resend (both have free plans and use HTTPS, which Render's free plan allows).
 * With neither configured it logs the email instead (development / demo mode) and returns false.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger('Email');
  readonly provider = emailProvider;
  readonly enabled = emailProvider !== 'none';

  async send(to: string, subject: string, text: string, action?: { label: string; url: string }, code?: string) {
    const body = esc(text).replace(/\n/g, '<br>');
    const html = `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px">
      <h2 style="color:#7c3aed;margin:0 0 12px">CareShelf</h2>
      <p style="font-size:15px;line-height:1.6;color:#1f2937">${code ? body.replace(esc(code), `<span style="display:block;margin:16px 0;font-size:32px;font-weight:700;letter-spacing:8px;color:#7c3aed">${esc(code)}</span>`) : body}</p>
      ${action ? `<p><a href="${esc(action.url)}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(action.label)}</a></p>` : ''}
      <p style="font-size:12px;color:#6b7280">You received this because you have a CareShelf account.</p></div>`;
    const plain = action ? `${text}\n\n${action.label}: ${action.url}` : text;
    if (!this.enabled) {
      this.logger.log(`[email disabled] to=${to} subject="${subject}"${action ? ` link=${action.url}` : ''}`);
      return false;
    }
    try {
      const from = parseFrom(env.EMAIL_FROM);
      const res =
        this.provider === 'brevo'
          ? await fetch('https://api.brevo.com/v3/smtp/email', {
              method: 'POST',
              headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ sender: from, to: [{ email: to }], subject, htmlContent: html, textContent: plain }),
            })
          : await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html, text: plain }),
            });
      if (!res.ok) this.logger.warn(`${this.provider} rejected email to ${to}: ${res.status} ${await res.text()}`);
      return res.ok;
    } catch (e: any) {
      this.logger.warn(`Email send failed: ${e.message}`);
      return false;
    }
  }
}
