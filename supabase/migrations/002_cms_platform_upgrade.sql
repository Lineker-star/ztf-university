-- ════════════════════════════════════════════════════════════════════════════
-- ZTF University Institute — Migration 002: CMS platform upgrade + security
--
-- Idempotent: safe to run more than once.
-- Run in Supabase Dashboard → SQL Editor (or `supabase db push`).
--
-- What it does
--   1. is_admin() helper — the single source of truth for "who is an admin"
--   2. Schema fixes on existing tables (columns the admin CMS already uses)
--   3. New tables: applications, cms_announcements, cms_social_links, cms_ads,
--      cms_partners, admin_audit_log
--   4. Row Level Security rebuilt from scratch on every CMS table:
--        • public can READ published content only
--        • only active rows in admin_users can WRITE
--        • applications & contact messages are private (admin-only)
--   5. Storage buckets: cms-uploads (public images) and
--      application-documents (private, admin-only)
--   6. Audit-log triggers on content tables
-- ════════════════════════════════════════════════════════════════════════════

begin;


-- ─── 1. Admin helper ────────────────────────────────────────────────────────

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
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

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
  );
$$;

revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to authenticated, service_role;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─── 2. Schema fixes on existing tables ────────────────────────────────────

-- Institutes: explicit kind (higher institute / standalone school / vocational)
alter table public.cms_institutes
  add column if not exists kind text,
  add column if not exists image_url text;

update public.cms_institutes
set kind = case
  when coalesce(is_standalone, false) then 'standalone_school'
  when code_en ilike 'IFP%' then 'vocational'
  else 'higher_institute'
end
where kind is null;

alter table public.cms_institutes alter column kind set default 'higher_institute';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cms_institutes_kind_check') then
    alter table public.cms_institutes
      add constraint cms_institutes_kind_check
      check (kind in ('higher_institute', 'standalone_school', 'vocational'));
  end if;
  if not exists (
    select 1 from pg_indexes where schemaname = 'public' and indexname = 'cms_institutes_code_en_uidx'
  ) then
    -- de-duplicate before adding the unique index (needed for ON CONFLICT (code_en))
    delete from public.cms_institutes a
    using public.cms_institutes b
    where a.code_en = b.code_en and a.ctid > b.ctid;
    create unique index cms_institutes_code_en_uidx on public.cms_institutes (code_en);
  end if;
end $$;

-- Schools
alter table public.cms_schools
  add column if not exists image_url text,
  add column if not exists created_at timestamptz default now();

-- Fields / domains: may belong directly to an institute (vocational institutes)
alter table public.cms_fields
  add column if not exists institute_id uuid references public.cms_institutes(id) on delete cascade,
  add column if not exists updated_at timestamptz default now(),
  add column if not exists created_at timestamptz default now();
alter table public.cms_fields alter column school_id drop not null;
update public.cms_fields f
set institute_id = s.institute_id
from public.cms_schools s
where f.school_id = s.id and f.institute_id is null;

-- Programs / specialties & fees
alter table public.cms_programs
  add column if not exists institute_id uuid references public.cms_institutes(id) on delete cascade,
  add column if not exists fee_notes_en text,
  add column if not exists fee_notes_fr text,
  add column if not exists is_featured boolean default false,
  add column if not exists created_at timestamptz default now();
alter table public.cms_programs alter column school_id drop not null;
-- Level is a free display label ("BSc / HND", "Vocational Certificate"…), edited in Admin → Structure & Fees.
alter table public.cms_programs drop constraint if exists cms_programs_level_check;
update public.cms_programs p
set institute_id = s.institute_id
from public.cms_schools s
where p.school_id = s.id and p.institute_id is null;

-- Page content (About, Privacy, Terms…)
alter table public.cms_page_content
  add column if not exists data jsonb,
  add column if not exists content text;
do $$ begin
  begin alter table public.cms_page_content alter column key drop not null; exception when others then null; end;
  begin alter table public.cms_page_content alter column content_en drop not null; exception when others then null; end;
end $$;
-- Admin editors upsert one row per (page, section).
delete from public.cms_page_content a using public.cms_page_content b
  where a.page = b.page and a.section is not distinct from b.section and a.ctid < b.ctid;
create unique index if not exists cms_page_content_page_section_uidx on public.cms_page_content (page, section);

-- Research
alter table public.cms_research
  add column if not exists journal_name text,
  add column if not exists doi_url text,
  add column if not exists published_date date,
  add column if not exists updated_at timestamptz default now();

-- Gallery
alter table public.cms_gallery
  add column if not exists is_active boolean default true;

-- Contact messages
alter table public.contact_messages
  add column if not exists reply_sent boolean default false,
  add column if not exists status text default 'new';

-- Admin users: the TOTP secret was never used by the app and must not be stored
-- in a table readable from the browser.
alter table public.admin_users drop column if exists totp_secret;

-- ─── 3. New tables ─────────────────────────────────────────────────────────

create sequence if not exists public.application_number_seq start 1001;

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  application_number text unique,
  first_name text not null default '',
  last_name text not null default '',
  date_of_birth date,
  gender text,
  nationality text,
  national_id text,
  email text not null default '',
  phone text not null default '',
  whatsapp text,
  address text,
  city text,
  country text,
  previous_school text,
  highest_qualification text,
  gpa text,
  program_id uuid references public.cms_programs(id) on delete set null,
  program_applied text not null default '',
  school_applied text not null default '',
  study_mode text default 'on-campus',
  academic_year text,
  emergency_name text,
  emergency_phone text,
  emergency_relation text,
  agreed_to_terms boolean default false,
  agreed_to_privacy boolean default false,
  status text not null default 'pending',
  notes text,
  photo_path text,
  certificate_path text,
  id_document_path text,
  photo_url text,
  certificate_url text,
  source_ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text
);

-- Bring a pre-existing applications table (from migration 001) up to date.
alter table public.applications
  add column if not exists national_id text,
  add column if not exists city text,
  add column if not exists country text,
  add column if not exists gpa text,
  add column if not exists program_id uuid references public.cms_programs(id) on delete set null,
  add column if not exists agreed_to_terms boolean default false,
  add column if not exists agreed_to_privacy boolean default false,
  add column if not exists photo_path text,
  add column if not exists certificate_path text,
  add column if not exists id_document_path text,
  add column if not exists source_ip_hash text,
  add column if not exists updated_at timestamptz default now(),
  add column if not exists reviewed_by text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'applications_status_check') then
    alter table public.applications add constraint applications_status_check
      check (status in ('pending', 'under_review', 'accepted', 'rejected', 'waitlisted', 'enrolled'));
  end if;
end $$;

create or replace function public.set_application_number()
returns trigger
language plpgsql
as $$
begin
  if new.application_number is null or new.application_number = '' then
    new.application_number := 'ZTF-' || to_char(now(), 'YYYY') || '-' ||
      lpad(nextval('public.application_number_seq')::text, 5, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_application_number on public.applications;
create trigger trg_application_number
  before insert on public.applications
  for each row execute function public.set_application_number();

drop trigger if exists trg_applications_updated on public.applications;
create trigger trg_applications_updated
  before update on public.applications
  for each row execute function public.touch_updated_at();

create index if not exists applications_status_idx on public.applications (status);
create index if not exists applications_created_idx on public.applications (created_at desc);
create index if not exists applications_email_idx on public.applications (lower(email));

-- Public status lookup: requires BOTH the application number and the email.
create or replace function public.check_application_status(p_number text, p_email text)
returns table (
  application_number text,
  status text,
  first_name text,
  last_name text,
  program_applied text,
  school_applied text,
  created_at timestamptz,
  reviewed_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select a.application_number, a.status, a.first_name, a.last_name,
         a.program_applied, a.school_applied, a.created_at, a.reviewed_at
  from public.applications a
  where upper(trim(a.application_number)) = upper(trim(p_number))
    and lower(trim(a.email)) = lower(trim(p_email))
  limit 1;
$$;

revoke all on function public.check_application_status(text, text) from public;
grant execute on function public.check_application_status(text, text) to anon, authenticated, service_role;

create table if not exists public.cms_announcements (
  id uuid primary key default gen_random_uuid(),
  title_en text not null default '',
  title_fr text default '',
  content_en text default '',
  content_fr text default '',
  type text default 'info',
  link_url text,
  show_on_home boolean default true,
  is_active boolean default true,
  expires_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.cms_announcements add column if not exists link_url text;

create table if not exists public.cms_social_links (
  id uuid primary key default gen_random_uuid(),
  platform text not null default 'website',
  label text,
  handle text,
  url text not null default '',
  show_in_header boolean default false,
  show_in_footer boolean default true,
  show_floating boolean default false,
  show_on_contact boolean default true,
  display_order int default 0,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.cms_ads (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  title_en text default '',
  title_fr text default '',
  body_en text default '',
  body_fr text default '',
  image_url text,
  link_url text,
  cta_label_en text,
  cta_label_fr text,
  placement text not null default 'home_middle',
  pages text[] default '{}',
  theme text default 'gold',
  open_in_new_tab boolean default false,
  starts_at timestamptz,
  ends_at timestamptz,
  display_order int default 0,
  is_active boolean default true,
  impressions int default 0,
  clicks int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cms_ads_placement_check') then
    alter table public.cms_ads add constraint cms_ads_placement_check check (placement in (
      'announcement_bar', 'popup', 'home_after_hero', 'home_middle', 'home_before_footer', 'page_top', 'footer'
    ));
  end if;
end $$;

-- Anonymous click / impression counters for ads (no other write access).
create or replace function public.track_ad(p_ad_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind = 'click' then
    update public.cms_ads set clicks = coalesce(clicks, 0) + 1 where id = p_ad_id and is_active;
  elsif p_kind = 'impression' then
    update public.cms_ads set impressions = coalesce(impressions, 0) + 1 where id = p_ad_id and is_active;
  end if;
end;
$$;

revoke all on function public.track_ad(uuid, text) from public;
grant execute on function public.track_ad(uuid, text) to anon, authenticated;

create table if not exists public.cms_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  logo_url text,
  website_url text,
  display_order int default 0,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_email text,
  action text not null,
  table_name text not null,
  record_id text,
  summary text,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['cms_announcements', 'cms_social_links', 'cms_ads', 'cms_partners'] loop
    execute format('drop trigger if exists trg_%1$s_updated on public.%1$I', t);
    execute format('create trigger trg_%1$s_updated before update on public.%1$I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Seed social links from existing Site Settings (only if the table is empty)
insert into public.cms_social_links (platform, label, url, display_order, show_in_footer, show_on_contact, show_in_header)
select s.platform, s.label, cs.value, s.ord, true, true, s.ord <= 2
from (values
  ('facebook', 'Facebook', 'facebook_url', 1),
  ('instagram', 'Instagram', 'instagram_url', 2),
  ('youtube', 'YouTube', 'youtube_url', 3),
  ('tiktok', 'TikTok', 'tiktok_url', 4),
  ('twitter', 'X (Twitter)', 'twitter_url', 5),
  ('linkedin', 'LinkedIn', 'linkedin_url', 6)
) as s(platform, label, setting_key, ord)
join public.cms_site_settings cs on cs.key = s.setting_key and coalesce(cs.value, '') <> ''
where not exists (select 1 from public.cms_social_links);

insert into public.cms_social_links (platform, label, url, display_order, show_in_footer, show_on_contact, show_floating)
select 'whatsapp', 'WhatsApp', 'https://wa.me/' || regexp_replace(cs.value, '\D', '', 'g'), 10, true, true, true
from public.cms_site_settings cs
where cs.key = 'whatsapp_number' and coalesce(cs.value, '') <> ''
  and not exists (select 1 from public.cms_social_links where platform = 'whatsapp');

-- Seed partners (only if empty)
insert into public.cms_partners (name, display_order)
select name, ord from (values
  ('CMF International', 1), ('WUPFC', 2), ('RTVC Cameroon', 3),
  ('University of Yaoundé I', 4), ('African Union Education', 5), ('CEMAC Region', 6)
) as p(name, ord)
where not exists (select 1 from public.cms_partners);

-- ─── 4. Row Level Security ────────────────────────────────────────────────

-- Drop every existing policy on the tables we manage, then recreate them.
do $$
declare
  pol record;
  managed text[] := array[
    'admin_users', 'admin_otp', 'admin_audit_log', 'applications', 'contact_messages',
    'cms_institutes', 'cms_schools', 'cms_fields', 'cms_programs', 'cms_faculty', 'cms_research',
    'cms_blog_posts', 'cms_gallery', 'cms_hero_sections', 'cms_site_settings', 'cms_page_content',
    'cms_announcements', 'cms_social_links', 'cms_ads', 'cms_partners'
  ];
begin
  for pol in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename = any (managed)
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

do $$
declare
  t text;
  -- content tables: everyone reads active rows, admins read & write everything
  with_active text[] := array[
    'cms_institutes', 'cms_schools', 'cms_fields', 'cms_programs', 'cms_faculty', 'cms_research',
    'cms_gallery', 'cms_hero_sections', 'cms_announcements', 'cms_social_links', 'cms_ads', 'cms_partners'
  ];
  -- content tables without an is_active flag: everyone reads all rows
  read_all text[] := array['cms_site_settings', 'cms_page_content'];
begin
  foreach t in array with_active || read_all || array['cms_blog_posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy admin_all on public.%I for all to authenticated
                    using (public.is_admin()) with check (public.is_admin())', t);
  end loop;

  foreach t in array with_active loop
    execute format('create policy public_read on public.%I for select to anon, authenticated
                    using (coalesce(is_active, true))', t);
  end loop;

  foreach t in array read_all loop
    execute format('create policy public_read on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

create policy public_read on public.cms_blog_posts for select to anon, authenticated
  using (coalesce(is_published, false));

-- Private tables: admins only. Public inserts go through server API routes
-- that use the service-role key (which bypasses RLS) after validation.
alter table public.applications enable row level security;
alter table public.contact_messages enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.admin_users enable row level security;
alter table public.admin_otp enable row level security;

create policy admin_all on public.applications for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.contact_messages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy admin_read on public.admin_audit_log for select to authenticated
  using (public.is_admin());

-- Admin users: any admin can see the team; only super admins can change it.
create policy admin_read on public.admin_users for select to authenticated
  using (public.is_admin());
create policy super_admin_write on public.admin_users for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- admin_otp: no policies → no access except service role.

-- ─── 5. Storage ───────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cms-uploads', 'cms-uploads', true, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('application-documents', 'application-documents', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cms uploads public read" on storage.objects;
drop policy if exists "cms uploads admin insert" on storage.objects;
drop policy if exists "cms uploads admin update" on storage.objects;
drop policy if exists "cms uploads admin delete" on storage.objects;
drop policy if exists "application docs admin read" on storage.objects;
drop policy if exists "application docs admin delete" on storage.objects;

create policy "cms uploads public read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'cms-uploads');
create policy "cms uploads admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'cms-uploads' and public.is_admin());
create policy "cms uploads admin update" on storage.objects for update to authenticated
  using (bucket_id = 'cms-uploads' and public.is_admin());
create policy "cms uploads admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'cms-uploads' and public.is_admin());
create policy "application docs admin read" on storage.objects for select to authenticated
  using (bucket_id = 'application-documents' and public.is_admin());
create policy "application docs admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'application-documents' and public.is_admin());

-- ─── 6. Audit log ─────────────────────────────────────────────────────────

create or replace function public.audit_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.admin_audit_log (actor_email, action, table_name, record_id, summary)
  values (
    coalesce(auth.jwt() ->> 'email', 'system'),
    lower(tg_op),
    tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'key'),
    left(coalesce(rec ->> 'name_en', rec ->> 'title_en', rec ->> 'full_name', rec ->> 'name',
                  rec ->> 'key', rec ->> 'application_number', rec ->> 'email', ''), 160)
  );
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'cms_institutes', 'cms_schools', 'cms_fields', 'cms_programs', 'cms_faculty', 'cms_research',
    'cms_blog_posts', 'cms_gallery', 'cms_hero_sections', 'cms_site_settings', 'cms_page_content',
    'cms_announcements', 'cms_social_links', 'cms_ads', 'cms_partners', 'admin_users'
  ] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I
                    for each row execute function public.audit_change()', t);
  end loop;
end $$;

-- Applications: log status changes only (not every public submission).
create or replace function public.audit_application_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.admin_audit_log (actor_email, action, table_name, record_id, summary)
    values (coalesce(auth.jwt() ->> 'email', 'system'), 'status:' || new.status, 'applications',
            new.id::text, new.application_number);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_audit_status on public.applications;
create trigger trg_audit_status after update on public.applications
  for each row execute function public.audit_application_status();

-- ─── 7. Realtime (admin badges) ──────────────────────────────────────────

do $$
begin
  begin
    alter publication supabase_realtime add table public.applications;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.contact_messages;
  exception when others then null;
  end;
end $$;

commit;

select 'Migration 002 complete' as result;
