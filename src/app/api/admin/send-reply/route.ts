import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail, emailLayout } from '@/lib/email';
import { escapeMultiline, isSameOrigin, singleLine } from '@/lib/security';

const schema = z.object({
  messageId: z.string().uuid().optional(),
  to: z.string().email(),
  subject: z.string().min(1).max(200),
  message: z.string().min(1).max(10000),
});

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const { messageId, to, subject, message } = parsed.data;

  const result = await sendEmail({
    to,
    subject: singleLine(subject),
    html: emailLayout(`<div>${escapeMultiline(message)}</div>`),
    replyTo: process.env.ADMIN_NOTIFY_EMAIL || undefined,
  });

  if (!result.sent && !result.skipped) {
    return NextResponse.json({ error: result.error || 'Failed to send email' }, { status: 502 });
  }

  if (messageId) {
    await createAdminClient()
      .from('contact_messages')
      .update({ reply_sent: true, replied_at: new Date().toISOString(), is_read: true })
      .eq('id', messageId);
  }

  return NextResponse.json({ success: true, skipped: !!result.skipped });
}
