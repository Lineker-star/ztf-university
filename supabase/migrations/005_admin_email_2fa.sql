-- ═══════════════════════════════════════════════════════════════════════════
-- 005 — Admin two-step sign-in (email code) + private entry link (idempotent)
--
-- After the password, a 6-digit code is emailed to the admin. Only once it is
-- entered does the sign-in session (JWT claim session_id) become "verified".
-- is_admin() / is_super_admin() require a verified session, so every RLS-protected
-- admin write needs the email code — not just the admin pages.
--
-- These tables have RLS enabled and NO policies: only the server (service role)
-- can read or write them.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.admin_mfa_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  session_id text not null,
  code_hash text not null,
  attempts int not null default 0,
  used boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists admin_mfa_codes_session_idx on public.admin_mfa_codes (session_id, created_at desc);
create index if not exists admin_mfa_codes_email_idx on public.admin_mfa_codes (lower(email), created_at desc);

create table if not exists public.admin_mfa_sessions (
  session_id text primary key,
  email text not null,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Private server-only settings (e.g. the secret admin entry path).
create table if not exists public.admin_private_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_mfa_codes enable row level security;
alter table public.admin_mfa_sessions enable row level security;
alter table public.admin_private_settings enable row level security;
revoke all on public.admin_mfa_codes, public.admin_mfa_sessions, public.admin_private_settings from anon, authenticated;

-- True when the caller's current sign-in session passed the email code.
create or replace function public.admin_mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_mfa_sessions m
    where m.session_id = coalesce(auth.jwt() ->> 'session_id', '')
      and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and m.expires_at > now()
  );
$$;
revoke all on function public.admin_mfa_ok() from public;
grant execute on function public.admin_mfa_ok() to anon, authenticated, service_role;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users au
    where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and coalesce(au.is_active, true) = true
  ) and public.admin_mfa_ok();
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users au
    where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and coalesce(au.is_active, true) = true
      and au.role = 'super_admin'
  ) and public.admin_mfa_ok();
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to anon, authenticated, service_role;

commit;
