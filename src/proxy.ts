import { NextResponse, type NextRequest } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import createIntlMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { locales } from '@/lib/i18n/request';
import { authContextFrom, lookupAdmin } from '@/lib/auth/admin';
import { isMfaVerified } from '@/lib/auth/mfa';
import { createAdminClient } from '@/lib/supabase/admin';

const ADMIN_BASE = '/iuztf-management';
const PUBLIC_ADMIN_PATHS = [`${ADMIN_BASE}/login`, `${ADMIN_BASE}/login/reset`, `${ADMIN_BASE}/login/update-password`];
/** Password-reset emails land here, possibly on another device — reachable without the entry cookie. */
const UNGATED_PATHS = [`${ADMIN_BASE}/login/update-password`];
const GATE_COOKIE = 'mgmt_gate';
const GATE_MAX_AGE = 60 * 60 * 24 * 30;

const intl = createIntlMiddleware({
  locales,
  defaultLocale: 'en',
  localeDetection: true,
});

// ─── Secret entry link ──────────────────────────────────────────────────────
// The admin portal is only reachable after visiting https://<site>/<entry path>.
// The path is set in Vercel (ADMIN_ENTRY_PATH) or in the private DB table
// admin_private_settings (key "admin_entry_path"). Never stored in the repository.
// When neither is set, the gate is off.

let entryCache: { value: string; at: number } | null = null;

async function getEntryPath(): Promise<string> {
  const fromEnv = (process.env.ADMIN_ENTRY_PATH || '').replace(/^\/+|\/+$/g, '');
  if (fromEnv) return fromEnv;
  if (entryCache && Date.now() - entryCache.at < 60_000) return entryCache.value;
  let value = '';
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      const { data } = await createAdminClient().from('admin_private_settings').select('value').eq('key', 'admin_entry_path').maybeSingle();
      value = String(data?.value || '').replace(/^\/+|\/+$/g, '');
    } catch { /* table missing → gate off */ }
  }
  entryCache = { value, at: Date.now() };
  return value;
}

const gateToken = (entry: string) =>
  createHmac('sha256', process.env.ADMIN_2FA_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'gate').update(`gate:${entry}`).digest('hex');

function gateOk(req: NextRequest, entry: string): boolean {
  const got = req.cookies.get(GATE_COOKIE)?.value || '';
  const want = gateToken(entry);
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

function notFound(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = '/en/__not-found';
  url.search = '';
  return NextResponse.rewrite(url, { status: 404 });
}

/**
 * Server-side gate for the admin portal: refreshes the Supabase session cookie
 * and only lets through active admins whose session passed the email code.
 */
async function adminGate(req: NextRequest): Promise<NextResponse> {
  const res = NextResponse.next({ request: req });
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('Cache-Control', 'no-store');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return res;

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookies) => {
        cookies.forEach(({ name, value }) => req.cookies.set(name, value));
        cookies.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });

  const ctx = await authContextFrom(supabase);
  const isPublic = PUBLIC_ADMIN_PATHS.includes(req.nextUrl.pathname.replace(/\/$/, ''));
  if (isPublic) return res;

  const admin = ctx ? await lookupAdmin(ctx.userId, ctx.email) : null;
  const verified = admin && ctx ? await isMfaVerified(ctx.sessionId, ctx.email) : false;
  if (!admin || !verified) {
    const login = req.nextUrl.clone();
    login.pathname = `${ADMIN_BASE}/login`;
    login.search = !ctx ? '' : !admin ? '?error=not_authorized' : '?step=verify';
    const redirect = NextResponse.redirect(login);
    res.cookies.getAll().forEach(c => redirect.cookies.set(c));
    return redirect;
  }
  return res;
}

export default async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isAdminPath = pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`);
  const segment = pathname.split('/')[1] || '';
  const maybeEntry = !isAdminPath && segment && !(locales as readonly string[]).includes(segment) && pathname.split('/').length === 2;

  if (isAdminPath || maybeEntry) {
    const entry = await getEntryPath();
    if (maybeEntry && entry && segment === entry) {
      const login = req.nextUrl.clone();
      login.pathname = `${ADMIN_BASE}/login`;
      login.search = '';
      const redirect = NextResponse.redirect(login);
      redirect.headers.set('X-Robots-Tag', 'noindex, nofollow');
      redirect.headers.set('Cache-Control', 'no-store');
      redirect.cookies.set(GATE_COOKIE, gateToken(entry), {
        httpOnly: true, secure: req.nextUrl.protocol === 'https:', sameSite: 'lax', path: '/', maxAge: GATE_MAX_AGE,
      });
      return redirect;
    }
    if (isAdminPath) {
      const ungated = UNGATED_PATHS.includes(pathname.replace(/\/$/, ''));
      if (entry && !ungated && !gateOk(req, entry)) return notFound(req);
      return adminGate(req);
    }
  }
  return intl(req);
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|admin|.*\\..*).*)'],
};
