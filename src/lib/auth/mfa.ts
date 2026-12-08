import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Email-code second step for admin sign-in.
 *
 * A code is bound to the Supabase sign-in session (JWT claim `session_id`).
 * When it is verified, a row in admin_mfa_sessions marks that session as
 * verified; the database's is_admin() checks the same row, so RLS enforces it too.
 */
export const CODE_TTL_MIN = 10;
export const MFA_SESSION_HOURS = 12;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_S = 45;
const MAX_CODES_PER_HOUR = 6;

const secret = () => process.env.ADMIN_2FA_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const hashCode = (sessionId: string, code: string) =>
  createHash('sha256').update(`${sessionId}:${code}:${secret()}`).digest('hex');

export async function isMfaVerified(sessionId: string | undefined, email: string): Promise<boolean> {
  if (!sessionId || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  try {
    const { data, error } = await createAdminClient()
      .from('admin_mfa_sessions')
      .select('email, expires_at')
      .eq('session_id', sessionId)
      .maybeSingle();
    if (error || !data) return false;
    return data.email.toLowerCase() === email.toLowerCase() && new Date(data.expires_at).getTime() > Date.now();
  } catch {
    return false;
  }
}

export type IssueResult = { ok: true; code: string } | { ok: false; status: number; error: string };

/** Create a fresh code for this session (rate-limited). The caller emails it. */
export async function issueCode(sessionId: string, email: string): Promise<IssueResult> {
  const db = createAdminClient();
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { data: recent, error } = await db
    .from('admin_mfa_codes')
    .select('created_at, session_id')
    .ilike('email', email)
    .gte('created_at', hourAgo)
    .order('created_at', { ascending: false });
  if (error) return { ok: false, status: 503, error: 'Two-step sign-in is not set up yet: run the latest database update (supabase/RUN_IN_SQL_EDITOR.sql).' };
  if ((recent?.length || 0) >= MAX_CODES_PER_HOUR) return { ok: false, status: 429, error: 'Too many codes requested. Try again in an hour.' };
  const last = recent?.[0];
  if (last && Date.now() - new Date(last.created_at).getTime() < RESEND_COOLDOWN_S * 1000) {
    return { ok: false, status: 429, error: `Please wait ${RESEND_COOLDOWN_S} seconds before requesting another code.` };
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  // Invalidate earlier codes for this session, and tidy old rows.
  await db.from('admin_mfa_codes').update({ used: true }).eq('session_id', sessionId).eq('used', false);
  await db.from('admin_mfa_codes').delete().lt('created_at', new Date(Date.now() - 86400_000).toISOString());
  const { error: insErr } = await db.from('admin_mfa_codes').insert({
    email: email.toLowerCase(), session_id: sessionId, code_hash: hashCode(sessionId, code),
    expires_at: new Date(Date.now() + CODE_TTL_MIN * 60_000).toISOString(),
  });
  if (insErr) return { ok: false, status: 500, error: 'Could not create a code. Please try again.' };
  return { ok: true, code };
}

export type VerifyResult = { ok: true } | { ok: false; status: number; error: string };

export async function verifyCode(sessionId: string, email: string, code: string): Promise<VerifyResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, status: 400, error: 'Enter the 6-digit code from the email.' };
  const db = createAdminClient();
  const { data: row, error } = await db
    .from('admin_mfa_codes')
    .select('id, code_hash, attempts, expires_at')
    .eq('session_id', sessionId)
    .eq('used', false)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, status: 503, error: 'Two-step sign-in is not set up yet: run the latest database update.' };
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return { ok: false, status: 400, error: 'This code has expired. Request a new one.' };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, status: 429, error: 'Too many wrong codes. Request a new one.' };

  const expected = Buffer.from(row.code_hash, 'hex');
  const given = Buffer.from(hashCode(sessionId, code), 'hex');
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await db.from('admin_mfa_codes').update({ attempts: row.attempts + 1 }).eq('id', row.id);
    const left = MAX_ATTEMPTS - row.attempts - 1;
    return { ok: false, status: 400, error: left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong codes. Request a new one.' };
  }

  await db.from('admin_mfa_codes').update({ used: true }).eq('id', row.id);
  const { error: upErr } = await db.from('admin_mfa_sessions').upsert({
    session_id: sessionId, email: email.toLowerCase(), verified_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + MFA_SESSION_HOURS * 3600_000).toISOString(),
  }, { onConflict: 'session_id' });
  if (upErr) return { ok: false, status: 500, error: 'Could not complete sign-in. Please try again.' };
  await db.from('admin_mfa_sessions').delete().lt('expires_at', new Date().toISOString());
  await db.from('admin_audit_log').insert({ actor_email: email.toLowerCase(), action: 'sign-in', table_name: 'auth', summary: 'Signed in with email code' }).then(() => {}, () => {});
  return { ok: true };
}

export const maskEmail = (email: string) => {
  const [user, domain] = email.split('@');
  if (!domain) return email;
  return `${user.slice(0, 2)}${'•'.repeat(Math.max(1, user.length - 2))}@${domain}`;
};
