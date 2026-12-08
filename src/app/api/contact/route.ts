import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail, emailLayout, detailRows, ADMIN_NOTIFY_EMAIL } from '@/lib/email';
import { clientIp, escapeHtml, escapeMultiline, isSameOrigin, rateLimit, singleLine } from '@/lib/security';

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(40).optional().default(''),
  subject: z.string().trim().max(200).optional().default('General Inquiry'),
  message: z.string().trim().min(5).max(5000),
  website: z.string().max(0).optional(), // honeypot — must stay empty
});

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!rateLimit(`contact:${clientIp(req)}`, 5, 10 * 60_000)) {
    return NextResponse.json({ error: 'Too many messages. Please try again later.' }, { status: 429 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    // Silently accept honeypot hits so bots learn nothing.
    if (parsed.error.issues.some(i => i.path[0] === 'website')) return NextResponse.json({ success: true });
    return NextResponse.json({ error: 'Please fill in your name, a valid email and a message.' }, { status: 400 });
  }
  const { name, email, phone, subject, message } = parsed.data;
  const cleanSubject = singleLine(subject || 'General Inquiry');

  const { error: dbError } = await createAdminClient().from('contact_messages').insert({
    name, email, phone, subject: cleanSubject, message, is_read: false,
  });
  if (dbError) console.error('contact: db insert failed', dbError.message);

  const sentAt = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Douala' });
  const [notify] = await Promise.all([
    sendEmail({
      to: ADMIN_NOTIFY_EMAIL,
      replyTo: email,
      subject: singleLine(`New contact message: ${cleanSubject} — ${name}`),
      html: emailLayout(
        `<h2 style="color:#0A1628;margin-top:0">New message from the website</h2>${detailRows([
          ['Name', name], ['Email', email], ['Phone', phone || 'Not provided'], ['Subject', cleanSubject],
          ['Message', message], ['Sent at', `${sentAt} (Cameroon time)`],
        ])}`,
        'Reply directly to this email to respond.',
      ),
    }),
    sendEmail({
      to: email,
      subject: 'Message received — ZTF University Institute',
      html: emailLayout(`
        <p>Dear ${escapeHtml(name)},</p>
        <p>Thank you for contacting ZTF University Institute. We have received your message and will respond within <strong>24–48 hours</strong>.</p>
        <div style="background:#f5f5f5;border-left:4px solid #C9A84C;padding:14px;margin:18px 0">
          <p style="margin:0;font-weight:bold">Your message:</p>
          <p style="margin:8px 0 0;color:#555">${escapeMultiline(message)}</p>
        </div>
        <p>God bless you,<br/><strong>ZTF University Institute Team</strong></p>`),
    }),
  ]);

  if (dbError && !notify.sent) {
    return NextResponse.json({ error: 'Failed to send message. Please try again or contact us by phone.' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
