import { Injectable, Logger } from '@nestjs/common';
import { emailEnabled, env } from '../../configuration/env';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Sends email through Resend when configured; otherwise logs it (development / demo mode). */
@Injectable()
export class EmailService {
  private readonly logger = new Logger('Email');
  readonly enabled = emailEnabled;

  async send(to: string, subject: string, text: string, action?: { label: string; url: string }) {
    const html = `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;padding:24px">
      <h2 style="color:#0f766e;margin:0 0 12px">CareShelf</h2>
      <p style="font-size:15px;line-height:1.6;color:#1f2937">${esc(text).replace(/\n/g, '<br>')}</p>
      ${action ? `<p><a href="${esc(action.url)}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${esc(action.label)}</a></p>` : ''}
      <p style="font-size:12px;color:#6b7280">You received this because you have a CareShelf account.</p></div>`;
    if (!this.enabled) {
      this.logger.log(`[email disabled] to=${to} subject="${subject}"${action ? ` link=${action.url}` : ''}`);
      return false;
    }
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html, text: action ? `${text}\n\n${action.label}: ${action.url}` : text }),
      });
      if (!res.ok) this.logger.warn(`Resend rejected email to ${to}: ${res.status} ${await res.text()}`);
      return res.ok;
    } catch (e: any) {
      this.logger.warn(`Email send failed: ${e.message}`);
      return false;
    }
  }
}
