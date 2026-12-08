import type { SupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isMfaVerified } from '@/lib/auth/mfa';

export interface AdminSession {
  userId: string;
  email: string;
  role: string;
  fullName: string;
  sessionId: string;
  mfaVerified: boolean;
}

export interface AuthContext { userId: string; email: string; sessionId: string }

/** Verified identity from the Supabase JWT (signature checked by getClaims). */
export async function authContextFrom(supabase: SupabaseClient): Promise<AuthContext | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    const c = data?.claims;
    if (error || !c?.sub || !c.email) return null;
    return { userId: c.sub, email: String(c.email), sessionId: String(c.session_id || '') };
  } catch {
    return null;
  }
}

export async function getAuthContext(): Promise<AuthContext | null> {
  try {
    return await authContextFrom(await createServerClient());
  } catch {
    return null;
  }
}

/**
 * Returns the signed-in admin, or null.
 *
 * A user counts as an admin only if they are authenticated with Supabase Auth,
 * their email is an ACTIVE row in public.admin_users, AND (unless
 * `requireMfa: false`) the current sign-in session passed the email code.
 */
export async function getAdminSession({ requireMfa = true }: { requireMfa?: boolean } = {}): Promise<AdminSession | null> {
  const ctx = await getAuthContext();
  if (!ctx) return null;
  const admin = await lookupAdmin(ctx.userId, ctx.email);
  if (!admin) return null;
  const mfaVerified = await isMfaVerified(ctx.sessionId, ctx.email);
  if (requireMfa && !mfaVerified) return null;
  return { ...admin, sessionId: ctx.sessionId, mfaVerified };
}

export async function lookupAdmin(userId: string, email: string): Promise<Omit<AdminSession, 'sessionId' | 'mfaVerified'> | null> {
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

/** Use at the top of admin API routes (requires the email code step). */
export async function requireAdmin(): Promise<AdminSession | Response> {
  const session = await getAdminSession();
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return session;
}
