import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth/admin';
import { CODE_TTL_MIN, issueCode, maskEmail } from '@/lib/auth/mfa';
import { emailConfigured, emailLayout, sendEmail } from '@/lib/email';
import { isSameOrigin } from '@/lib/security';

/** POST — email a 6-digit sign-in code to the signed-in admin. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getAdminSession({ requireMfa: false });
  if (!session || !session.sessionId) return NextResponse.json({ error: 'Sign in with your password first.' }, { status: 401 });
  if (session.mfaVerified) return NextResponse.json({ verified: true });
  if (!emailConfigured()) {
    return NextResponse.json({ error: 'Email sending is not configured (SMTP_* or RESEND_API_KEY), so the sign-in code cannot be sent. Ask the site owner to set it in Vercel.' }, { status: 503 });
  }

  const issued = await issueCode(session.sessionId, session.email);
  if (!issued.ok) return NextResponse.json({ error: issued.error }, { status: issued.status });

  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const when = new Date().toLocaleString('en-GB', { timeZone: 'Africa/Douala', dateStyle: 'medium', timeStyle: 'short' });
  const result = await sendEmail({
    to: session.email,
    subject: `${issued.code} is your ZTF management portal code`,
    html: emailLayout(`
      <p>Hello${session.fullName ? ` ${session.fullName.replace(/[<>&"]/g, '')}` : ''},</p>
      <p>Use this code to finish signing in to the ZTF University management portal:</p>
      <p style="font-size:34px;font-weight:bold;letter-spacing:10px;text-align:center;color:#0A1628;background:#f7f3e6;border-radius:10px;padding:16px 0;margin:24px 0">${issued.code}</p>
      <p>The code expires in ${CODE_TTL_MIN} minutes and can only be used once.</p>
      <p style="color:#888;font-size:13px">Requested ${when} (Douala time) from IP ${ip.replace(/[^0-9a-fA-F.:]/g, '')}.<br/>
      If this wasn't you, someone knows your password: change it now and tell the super administrator.</p>`),
  });
  if (!result.sent) return NextResponse.json({ error: `The code could not be emailed${result.error ? `: ${result.error}` : ''}.` }, { status: 502 });
  return NextResponse.json({ sent: true, to: maskEmail(session.email), ttlMinutes: CODE_TTL_MIN });
}
