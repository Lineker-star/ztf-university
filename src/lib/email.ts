import { escapeHtml } from '@/lib/security';

/**
 * Transactional email. Two providers, configured in Vercel:
 *   SMTP (preferred when set) — any mailbox, e.g. Hostinger or Gmail:
 *     SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USER, SMTP_PASS
 *   Resend — RESEND_API_KEY
 *   EMAIL_FROM         — sender; with SMTP it must be the SMTP mailbox (or an alias of it)
 *   ADMIN_NOTIFY_EMAIL — where new contact messages / applications are announced
 * With neither provider configured every send is skipped (data is still saved).
 */
export const EMAIL_FROM = process.env.EMAIL_FROM || 'ZTF University Institute <noreply@ztfuniversity.com>';
export const ADMIN_NOTIFY_EMAIL = process.env.ADMIN_NOTIFY_EMAIL || 'info@ztfuniversity.com';

export interface SendResult { sent: boolean; skipped?: boolean; error?: string }

const smtpConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

/** True when at least one email provider is configured. */
export const emailConfigured = () => smtpConfigured() || Boolean(process.env.RESEND_API_KEY);

async function sendViaSmtp(opts: { to: string[]; subject: string; html: string; replyTo?: string }): Promise<SendResult> {
  try {
    const nodemailer = await import('nodemailer');
    const port = Number(process.env.SMTP_PORT || 465);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    const from = process.env.EMAIL_FROM || `ZTF University Institute <${process.env.SMTP_USER}>`;
    await transport.sendMail({ from, to: opts.to, subject: opts.subject, html: opts.html, replyTo: opts.replyTo });
    return { sent: true };
  } catch (e) {
    return { sent: false, error: e instanceof Error ? e.message : 'SMTP send failed' };
  }
}

export async function sendEmail(opts: {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}): Promise<SendResult> {
  const to = Array.isArray(opts.to) ? opts.to : [opts.to];
  if (smtpConfigured()) {
    const r = await sendViaSmtp({ ...opts, to });
    if (r.sent || !process.env.RESEND_API_KEY) return r;
    // SMTP failed but Resend is configured: try it as a fallback.
  }
  if (!process.env.RESEND_API_KEY) return { sent: false, skipped: true };
  try {
    const { Resend } = await import('resend');
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: EMAIL_FROM,
      to: Array.isArray(opts.to) ? opts.to : [opts.to],
      subject: opts.subject,
      html: opts.html,
      replyTo: opts.replyTo,
    });
    if (error) return { sent: false, error: error.message };
    return { sent: true };
  } catch (e) {
    return { sent: false, error: e instanceof Error ? e.message : 'send failed' };
  }
}

/** Branded wrapper. `bodyHtml` must already be escaped / trusted. */
export function emailLayout(bodyHtml: string, footerNote = ''): string {
  return `
<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;color:#333">
  <div style="background:#0A1628;padding:28px;text-align:center;border-radius:12px 12px 0 0">
    <h1 style="color:#C9A84C;margin:0;font-size:21px;letter-spacing:.5px">ZTF UNIVERSITY INSTITUTE</h1>
    <p style="color:#bbbbbb;margin:6px 0 0;font-size:12px">Institut Universitaire ZTF · Koumé – Bertoua, Cameroon</p>
  </div>
  <div style="padding:32px;border:1px solid #eeeeee;border-top:none;border-radius:0 0 12px 12px;line-height:1.6;font-size:15px">
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #eeeeee;margin:28px 0"/>
    <p style="color:#999;font-size:12px;text-align:center;margin:0">
      ${footerNote ? `${footerNote}<br/>` : ''}ZTF University Institute · Koumé, Bertoua, East Region, Cameroon<br/>
      <em>"Empowering World Innovators and Leaders for Global Impact"</em>
    </p>
  </div>
</div>`;
}

export function detailRows(rows: [string, unknown][]): string {
  return `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows
    .map(([k, v], i) => `<tr style="background:${i % 2 ? '#ffffff' : '#f7f7f7'}">
      <td style="padding:9px 10px;font-weight:bold;color:#0A1628;width:34%;vertical-align:top">${escapeHtml(k)}</td>
      <td style="padding:9px 10px;white-space:pre-wrap">${escapeHtml(v || '—')}</td></tr>`)
    .join('')}</table>`;
}
