import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth/admin';
import { verifyCode } from '@/lib/auth/mfa';
import { isSameOrigin } from '@/lib/security';

/** POST { code } — complete sign-in with the emailed code. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await getAdminSession({ requireMfa: false });
  if (!session || !session.sessionId) return NextResponse.json({ error: 'Sign in with your password first.' }, { status: 401 });
  if (session.mfaVerified) return NextResponse.json({ verified: true });
  const body = await req.json().catch(() => ({}));
  const code = String(body?.code ?? '').replace(/\s/g, '');
  const result = await verifyCode(session.sessionId, session.email, code);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ verified: true });
}
