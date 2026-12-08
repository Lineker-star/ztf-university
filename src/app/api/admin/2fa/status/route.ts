import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth/admin';
import { maskEmail } from '@/lib/auth/mfa';

/** GET — is there a password sign-in waiting for the email code? */
export async function GET() {
  const session = await getAdminSession({ requireMfa: false });
  if (!session) return NextResponse.json({ signedIn: false }, { headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json({ signedIn: true, verified: session.mfaVerified, to: maskEmail(session.email) }, { headers: { 'Cache-Control': 'no-store' } });
}
