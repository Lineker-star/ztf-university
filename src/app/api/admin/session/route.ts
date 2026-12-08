import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerClient } from '@/lib/supabase/server';

/** GET — who am I? Used by the admin shell. */
export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ admin: null }, { status: 401 });
  return NextResponse.json({ admin: session });
}

/**
 * POST — called right after a successful password sign-in.
 * Rejects (and signs out) any account that is not an active admin,
 * otherwise records last_login.
 */
export async function POST() {
  // Password step only — the email code is verified separately (/api/admin/2fa/verify).
  const session = await getAdminSession({ requireMfa: false });
  if (!session) {
    try {
      const supabase = await createServerClient();
      await supabase.auth.signOut();
    } catch { /* ignore */ }
    return NextResponse.json({ error: 'This account is not authorised to access the management portal.' }, { status: 403 });
  }
  await createAdminClient()
    .from('admin_users')
    .update({ last_login: new Date().toISOString() })
    .ilike('email', session.email);
  return NextResponse.json({ admin: session });
}
