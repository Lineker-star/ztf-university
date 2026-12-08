import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export interface AdminSession {
  userId: string;
  email: string;
  role: string;
  fullName: string;
}

/**
 * Returns the signed-in admin, or null.
 *
 * A user counts as an admin only if they are authenticated with Supabase Auth
 * AND their email is an ACTIVE row in public.admin_users. Merely having a
 * Supabase account (public sign-up is possible) is NOT enough.
 */
export async function getAdminSession(): Promise<AdminSession | null> {
  try {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email) return null;
    return await lookupAdmin(user.id, user.email);
  } catch {
    return null;
  }
}

export async function lookupAdmin(userId: string, email: string): Promise<AdminSession | null> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from('admin_users')
    .select('email, role, full_name, is_active')
    .ilike('email', email.trim())
    .maybeSingle();
  if (!data || data.is_active === false) return null;
  return { userId, email: data.email, role: data.role || 'admin', fullName: data.full_name || '' };
}

/** Use at the top of admin API routes. */
export async function requireAdmin(): Promise<AdminSession | Response> {
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return session;
}
