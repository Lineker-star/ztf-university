import { NextResponse, type NextRequest } from 'next/server';
import createIntlMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { locales } from '@/lib/i18n/request';
import { lookupAdmin } from '@/lib/auth/admin';

const ADMIN_BASE = '/iuztf-management';
const PUBLIC_ADMIN_PATHS = [`${ADMIN_BASE}/login`, `${ADMIN_BASE}/login/reset`, `${ADMIN_BASE}/login/update-password`];

const intl = createIntlMiddleware({
  locales,
  defaultLocale: 'en',
  localeDetection: true,
});

/**
 * Server-side gate for the admin portal: refreshes the Supabase session cookie
 * and only lets through users who are active rows in public.admin_users.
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

  const { data: { user } } = await supabase.auth.getUser();
  const isPublic = PUBLIC_ADMIN_PATHS.includes(req.nextUrl.pathname.replace(/\/$/, ''));
  if (isPublic) return res;

  const admin = user?.email ? await lookupAdmin(user.id, user.email) : null;
  if (!admin) {
    const login = req.nextUrl.clone();
    login.pathname = `${ADMIN_BASE}/login`;
    login.search = user ? '?error=not_authorized' : '';
    const redirect = NextResponse.redirect(login);
    res.cookies.getAll().forEach(c => redirect.cookies.set(c));
    return redirect;
  }
  return res;
}

export default async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`)) {
    return adminGate(req);
  }
  return intl(req);
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|admin|.*\\..*).*)'],
};
