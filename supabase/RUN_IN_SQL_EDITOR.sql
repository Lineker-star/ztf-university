-- Paste this whole file into Supabase Dashboard → SQL Editor → New query, then click "Run".
-- It is safe to run more than once.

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


-- ════════════════════════════════════════════════════════════════════════════
-- ZTF University Institute — Migration 003: seed academic structure & fees
-- GENERATED by scripts/generate-academic-seed.mjs from src/data/academic.ts
-- Do not edit by hand. Idempotent: inserts only when cms_schools is empty.
-- After seeding, manage everything in Admin → Academics → Structure & Fees.
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- Institutes: upsert by code (keeps any admin edits to names/descriptions)
insert into public.cms_institutes (code_en, code_fr, name_en, name_fr, description_en, description_fr, icon, color_class, is_standalone, kind, display_order, is_active)
values ('HIACOMST', 'ISASCOMT', 'Higher Institute of Agronomy, Communication Sciences and Technology', 'Institut Supérieur d''Agronomie, des Sciences de la Communication et de Technologie', 'Focuses on agricultural innovation, cutting-edge technology, and professional communication.', 'Axé sur l''innovation agricole, la technologie de pointe et la communication professionnelle.', '🌾', 'border-green-500', false, 'higher_institute', 1, true)
on conflict (code_en) do update set kind = excluded.kind, is_standalone = excluded.is_standalone;
insert into public.cms_institutes (code_en, code_fr, name_en, name_fr, description_en, description_fr, icon, color_class, is_standalone, kind, display_order, is_active)
values ('HILEPMAH', 'ISMEDMAH', 'Higher Institute of Legal Professions, Management and Humanities', 'Institut Supérieur des Métiers du Droit, de Management et des Humanités', 'Trains legal professionals, business leaders, and social scientists.', 'Forme les professionnels du droit, les chefs d''entreprise et les spécialistes des sciences sociales.', '⚖️', 'border-indigo-500', false, 'higher_institute', 2, true)
on conflict (code_en) do update set kind = excluded.kind, is_standalone = excluded.is_standalone;
insert into public.cms_institutes (code_en, code_fr, name_en, name_fr, description_en, description_fr, icon, color_class, is_standalone, kind, display_order, is_active)
values ('HIHS', 'ISSS', 'Higher Institute of Health Sciences', 'Institut Supérieur des Sciences de la Santé', 'Dedicated to academic health education and medical research.', 'Dédié à l''enseignement académique de la santé et à la recherche médicale.', '🏥', 'border-red-500', false, 'higher_institute', 3, true)
on conflict (code_en) do update set kind = excluded.kind, is_standalone = excluded.is_standalone;
insert into public.cms_institutes (code_en, code_fr, name_en, name_fr, description_en, description_fr, icon, color_class, is_standalone, kind, display_order, is_active)
values ('SHP', 'EMS', 'School of Health Professions', 'École des Métiers de la Santé', 'A specialised professional school providing hands-on, competency-based training for direct patient-care roles.', 'Une école professionnelle spécialisée offrant une formation pratique, axée sur les compétences, aux métiers du soin.', '💊', 'border-teal-500', true, 'standalone_school', 4, true)
on conflict (code_en) do update set kind = excluded.kind, is_standalone = excluded.is_standalone;
insert into public.cms_institutes (code_en, code_fr, name_en, name_fr, description_en, description_fr, icon, color_class, is_standalone, kind, display_order, is_active)
values ('IFPDD', 'IFPDD', 'Vocational Training Institute for Sustainable Development', 'Institut de Formation Professionnelle pour le Développement Durable', 'Short, practical vocational training in agronomy, applied technology and communication.', 'Formations professionnelles pratiques en agronomie, technologie appliquée et communication.', '🛠️', 'border-amber-500', false, 'vocational', 5, true)
on conflict (code_en) do update set kind = excluded.kind, is_standalone = excluded.is_standalone;
insert into public.cms_institutes (code_en, code_fr, name_en, name_fr, description_en, description_fr, icon, color_class, is_standalone, kind, display_order, is_active)
values ('IFPSH', 'IFPSH', 'Vocational Training Institute for Human Sciences', 'Institut de Formation Professionnelle des Sciences Humaines', 'Practical vocational training in health, human sciences and applied economics.', 'Formations professionnelles pratiques en santé, sciences humaines et économie appliquée.', '🌍', 'border-cyan-500', false, 'vocational', 6, true)
on conflict (code_en) do update set kind = excluded.kind, is_standalone = excluded.is_standalone;

do $seed$
begin
  if exists (select 1 from public.cms_schools) then
    raise notice 'cms_schools already has data — academic seed skipped';
    return;
  end if;

  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:agro')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'School of Agronomy and Biotechnology', 'École d''Agronomie et de Biotechnologie', '', '', '🌱', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:agro:0')::uuid, md5('ztf:school:agro')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Agronomy', 'Agronomy', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:agro:1')::uuid, md5('ztf:school:agro')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Forestry & Wildlife Management', 'Forestry & Wildlife Management', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:agro:2')::uuid, md5('ztf:school:agro')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Rural Sociology, Economics & Agricultural Extension', 'Rural Sociology, Economics & Agricultural Extension', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:agro:3')::uuid, md5('ztf:school:agro')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Aquaculture & Aquatic Product Development', 'Aquaculture & Aquatic Product Development', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:agro:4')::uuid, md5('ztf:school:agro')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Food Science & Biotechnology', 'Food Science & Biotechnology', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:agro:5')::uuid, md5('ztf:school:agro')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Agricultural Project Management', 'Agricultural Project Management', 6, true);
  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'School of Engineering & Applied Technology', 'École d''Ingénierie et de Technologie Appliquée', '', '', '🔧', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:eng:0')::uuid, md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Computer Engineering: Software Engineering, Cyber Security, Cloud Computing, DevOps, Graphics & Web Design', 'Computer Engineering: Software Engineering, Cyber Security, Cloud Computing, DevOps, Graphics & Web Design', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:eng:1')::uuid, md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Electrical & Electronic Engineering: Renewable Energy, Power Systems, Automation', 'Electrical & Electronic Engineering: Renewable Energy, Power Systems, Automation', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:eng:2')::uuid, md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Civil & Architectural Engineering: Architecture, Building Construction, Road Construction, Urban Planning', 'Civil & Architectural Engineering: Architecture, Building Construction, Road Construction, Urban Planning', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:eng:3')::uuid, md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Mechanical Engineering: Auto-mechanics, Aeronautics, Thermal Systems', 'Mechanical Engineering: Auto-mechanics, Aeronautics, Thermal Systems', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:eng:4')::uuid, md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Networks & Telecommunication', 'Networks & Telecommunication', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:eng:5')::uuid, md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Audiovisual Systems Engineering', 'Audiovisual Systems Engineering', 6, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:eng:6')::uuid, md5('ztf:school:eng')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Applied Sciences: Physics, Mathematics, Bio-Engineering, Environmental Engineering', 'Applied Sciences: Physics, Mathematics, Bio-Engineering, Environmental Engineering', 7, true);
  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:comm')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'School of Communication', 'École de Communication', '', '', '📡', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:comm:0')::uuid, md5('ztf:school:comm')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Journalism & Mass Communication', 'Journalism & Mass Communication', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:comm:1')::uuid, md5('ztf:school:comm')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Corporate Communication', 'Corporate Communication', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:comm:2')::uuid, md5('ztf:school:comm')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Trans-border & Intercultural Communication', 'Trans-border & Intercultural Communication', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:comm:3')::uuid, md5('ztf:school:comm')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Translation & Interpretation', 'Translation & Interpretation', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:comm:4')::uuid, md5('ztf:school:comm')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Cinematographic & Audiovisual Productions', 'Cinematographic & Audiovisual Productions', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:comm:5')::uuid, md5('ztf:school:comm')::uuid, (select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), 'Strategic Leadership', 'Strategic Leadership', 6, true);
  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'School of Legal Professions', 'École des Métiers du Droit', '', '', '⚖️', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:0')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Business & Corporate Law', 'Business & Corporate Law', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:1')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Land Regime & Law Practice', 'Land Regime & Law Practice', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:2')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'International Security, Defense & African Cooperation', 'International Security, Defense & African Cooperation', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:3')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Human Rights & Social Justice', 'Human Rights & Social Justice', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:4')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Conflict Resolution', 'Conflict Resolution', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:5')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'International Relations', 'International Relations', 6, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:6')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Public Administration', 'Public Administration', 7, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:7')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Decentralization & Local Governance', 'Decentralization & Local Governance', 8, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:8')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Customs & Transit', 'Customs & Transit', 9, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:9')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Tax Management', 'Tax Management', 10, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:law:10')::uuid, md5('ztf:school:law')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Land & Property Law', 'Land & Property Law', 11, true);
  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'School of Applied Economic Sciences', 'École des Sciences Économiques Appliquées', '', '', '💼', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:0')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Applied Economics', 'Applied Economics', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:1')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Accountancy', 'Accountancy', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:2')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Banking & Finance', 'Banking & Finance', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:3')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Business Management', 'Business Management', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:4')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Entrepreneurship', 'Entrepreneurship', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:5')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Insurance', 'Insurance', 6, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:6')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Project Management', 'Project Management', 7, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:7')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Logistics & Transport', 'Logistics & Transport', 8, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:8')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Port & Shipping Management', 'Port & Shipping Management', 9, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:econ:9')::uuid, md5('ztf:school:econ')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Taxation', 'Taxation', 10, true);
  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'School of Applied Human Sciences', 'École des Sciences Humaines Appliquées', '', '', '👥', 6, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:0')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Applied Linguistics', 'Applied Linguistics', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:1')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Human Resource Management', 'Human Resource Management', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:2')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Sociology', 'Sociology', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:3')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Anthropology', 'Anthropology', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:4')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Gender Studies', 'Gender Studies', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:5')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Psychology', 'Psychology', 6, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:6')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Education & Pedagogy', 'Education & Pedagogy', 7, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:7')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Gerontology', 'Gerontology', 8, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:8')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Nonprofit Management', 'Nonprofit Management', 9, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:9')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Family Studies', 'Family Studies', 10, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:hum:10')::uuid, md5('ztf:school:hum')::uuid, (select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), 'Human Services', 'Human Services', 11, true);
  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'School of Health Sciences', 'École des Sciences de la Santé', '', '', '🩺', 7, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:0')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Nursing Sciences', 'Nursing Sciences', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:1')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Medical Laboratory Analysis', 'Medical Laboratory Analysis', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:2')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Operating Room Assistant', 'Operating Room Assistant', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:3')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Radiological Techniques', 'Radiological Techniques', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:4')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Physiotherapy', 'Physiotherapy', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:5')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Pharmaceutical Sciences', 'Pharmaceutical Sciences', 6, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:6')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Environmental Health Engineering', 'Environmental Health Engineering', 7, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:7')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Public Health', 'Public Health', 8, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:8')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Dentistry & Stomatology', 'Dentistry & Stomatology', 9, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:9')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Midwifery', 'Midwifery', 10, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:health:10')::uuid, md5('ztf:school:health')::uuid, (select id from public.cms_institutes where code_en = 'HIHS' limit 1), 'Optician', 'Optician', 11, true);
  insert into public.cms_schools (id, institute_id, name_en, name_fr, description_en, description_fr, icon, display_order, is_active)
  values (md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'School of Health Professions', 'École des Métiers de la Santé', '', '', '💊', 8, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:0')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Nursing (Infirmerie)', 'Nursing (Infirmerie)', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:1')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Midwifery (Sage-femme)', 'Midwifery (Sage-femme)', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:2')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Medical Lab Technician', 'Medical Lab Technician', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:3')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Pharmacy Technician', 'Pharmacy Technician', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:4')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Physiotherapy', 'Physiotherapy', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:5')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Dental Nursing', 'Dental Nursing', 6, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:6')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Operating Theatre Technician', 'Operating Theatre Technician', 7, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:7')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Radiology Technician', 'Radiology Technician', 8, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:8')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Public Health Inspector', 'Public Health Inspector', 9, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:shp:9')::uuid, md5('ztf:school:shp')::uuid, (select id from public.cms_institutes where code_en = 'SHP' limit 1), 'Health Administration', 'Health Administration', 10, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:vti-agro')::uuid, null, (select id from public.cms_institutes where code_en = 'IFPDD' limit 1), 'Field of Agronomy', 'Domaine Agronomie', 1, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:vti-tech')::uuid, null, (select id from public.cms_institutes where code_en = 'IFPDD' limit 1), 'Field of Applied Technology', 'Domaine Technologie Appliquée', 2, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:vti-comm')::uuid, null, (select id from public.cms_institutes where code_en = 'IFPDD' limit 1), 'Field of Communication', 'Domaine Communication', 3, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:vti-health')::uuid, null, (select id from public.cms_institutes where code_en = 'IFPSH' limit 1), 'Field of Health Sciences', 'Domaine Sciences de la Santé', 4, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:vti-hum')::uuid, null, (select id from public.cms_institutes where code_en = 'IFPSH' limit 1), 'Field of Human Sciences', 'Domaine Sciences Humaines', 5, true);
  insert into public.cms_fields (id, school_id, institute_id, name_en, name_fr, display_order, is_active)
  values (md5('ztf:field:vti-econ')::uuid, null, (select id from public.cms_institutes where code_en = 'IFPSH' limit 1), 'Field of Applied Economic Sciences', 'Domaine Sciences Économiques Appliquées', 6, true);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:agro')::uuid, null, 'Agronomy and Biotechnology', 'Agronomie et Biotechnologie', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 450000, null, '[]'::jsonb, false, true, 1);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:agro')::uuid, null, 'Forestry & Wildlife Management', 'Gestion des Forêts et de la Faune', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 2);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:agro')::uuid, null, 'Food Science & Biotechnology', 'Sciences Alimentaires et Biotechnologie', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 450000, null, '[]'::jsonb, false, true, 3);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:eng')::uuid, null, 'Software Engineering', 'Génie Logiciel', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 550000, null, '[]'::jsonb, false, true, 4);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:eng')::uuid, null, 'Cyber Security', 'Cybersécurité', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 550000, null, '[]'::jsonb, false, true, 5);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:eng')::uuid, null, 'Cloud Computing', 'Cloud Computing', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 6);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:eng')::uuid, null, 'Electrical & Electronic Engineering', 'Génie Électrique et Électronique', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 7);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:eng')::uuid, null, 'Civil & Architectural Engineering', 'Génie Civil et Architecture', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 550000, null, '[]'::jsonb, false, true, 8);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:eng')::uuid, null, 'Mechanical Engineering', 'Génie Mécanique', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 9);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:eng')::uuid, null, 'Networks & Telecommunication', 'Réseaux et Télécommunications', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 10);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:comm')::uuid, null, 'Journalism & Mass Communication', 'Journalisme et Communication de Masse', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 400000, null, '[]'::jsonb, false, true, 11);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:comm')::uuid, null, 'Corporate Communication', 'Communication d''Entreprise', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 12);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:comm')::uuid, null, 'Translation & Interpretation', 'Traduction et Interprétation', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 400000, null, '[]'::jsonb, false, true, 13);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIACOMST' limit 1), md5('ztf:school:comm')::uuid, null, 'Strategic Leadership', 'Leadership Stratégique', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 14);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:law')::uuid, null, 'Business & Corporate Law', 'Droit des Affaires et des Entreprises', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 480000, null, '[]'::jsonb, false, true, 15);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:law')::uuid, null, 'Human Rights & Social Justice', 'Droits de l''Homme et Justice Sociale', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 480000, null, '[]'::jsonb, false, true, 16);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:law')::uuid, null, 'International Relations', 'Relations Internationales', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 17);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:law')::uuid, null, 'Public Administration', 'Administration Publique', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 18);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:econ')::uuid, null, 'Applied Economics', 'Économie Appliquée', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 19);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:econ')::uuid, null, 'Accountancy', 'Comptabilité', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 450000, null, '[]'::jsonb, false, true, 20);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:econ')::uuid, null, 'Banking & Finance', 'Banque et Finance', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 21);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:econ')::uuid, null, 'Business Management', 'Gestion des Affaires', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 450000, null, '[]'::jsonb, false, true, 22);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:econ')::uuid, null, 'Entrepreneurship', 'Entrepreneuriat', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 23);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:econ')::uuid, null, 'Logistics & Transport', 'Logistique et Transport', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 24);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:econ')::uuid, null, 'Online Business Management', 'Gestion des Affaires en Ligne', 'Diploma', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 300000, null, '[]'::jsonb, true, true, 25);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:hum')::uuid, null, 'Applied Linguistics', 'Linguistique Appliquée', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 26);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:hum')::uuid, null, 'Human Resource Management', 'Gestion des Ressources Humaines', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 400000, null, '[]'::jsonb, false, true, 27);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:hum')::uuid, null, 'Sociology', 'Sociologie', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 28);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:hum')::uuid, null, 'Psychology', 'Psychologie', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 400000, null, '[]'::jsonb, false, true, 29);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HILEPMAH' limit 1), md5('ztf:school:hum')::uuid, null, 'Education & Pedagogy', 'Éducation et Pédagogie', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 30);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIHS' limit 1), md5('ztf:school:health')::uuid, null, 'Nursing Sciences', 'Sciences Infirmières', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 500000, null, '[]'::jsonb, false, true, 31);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIHS' limit 1), md5('ztf:school:health')::uuid, null, 'Medical Laboratory Analysis', 'Analyses de Laboratoire Médical', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 32);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIHS' limit 1), md5('ztf:school:health')::uuid, null, 'Physiotherapy', 'Kinésithérapie', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 33);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIHS' limit 1), md5('ztf:school:health')::uuid, null, 'Pharmaceutical Sciences', 'Sciences Pharmaceutiques', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 550000, null, '[]'::jsonb, false, true, 34);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIHS' limit 1), md5('ztf:school:health')::uuid, null, 'Public Health', 'Santé Publique', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', 500000, null, '[]'::jsonb, false, true, 35);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIHS' limit 1), md5('ztf:school:health')::uuid, null, 'Dentistry & Stomatology', 'Odontologie et Stomatologie', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 36);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'HIHS' limit 1), md5('ztf:school:health')::uuid, null, 'Midwifery', 'Maïeutique', 'BTech', 1, 'HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe', null, null, '[]'::jsonb, false, true, 37);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Nursing / Infirmerie', 'Infirmerie', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 350000, null, '[]'::jsonb, false, true, 38);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Midwifery / Sage-femme', 'Sage-femme', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 350000, null, '[]'::jsonb, false, true, 39);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Medical Lab Technology', 'Technologie de Laboratoire Médical', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', 350000, null, '[]'::jsonb, false, true, 40);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Pharmacy Technician', 'Technicien en Pharmacie', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', null, null, '[]'::jsonb, false, true, 41);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Physiotherapy Assistant', 'Assistant Kinésithérapeute', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', null, null, '[]'::jsonb, false, true, 42);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Dental Nursing', 'Soins Dentaires', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', null, null, '[]'::jsonb, false, true, 43);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Operating Theatre Technician', 'Technicien de Bloc Opératoire', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', null, null, '[]'::jsonb, false, true, 44);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Radiology Technician', 'Technicien en Radiologie', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', null, null, '[]'::jsonb, false, true, 45);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'SHP' limit 1), md5('ztf:school:shp')::uuid, null, 'Public Health Inspector', 'Inspecteur de Santé Publique', 'HND', 2, 'GCE A/L or BACC', 'GCE A/L ou BACC', null, null, '[]'::jsonb, false, true, 46);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Agropastoral Advisory', 'Agropastoral Advisory', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 47);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Agropastoral Entrepreneurship', 'Agropastoral Entrepreneurship', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 48);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Plant Production', 'Plant Production', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 49);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Animal Production', 'Animal Production', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 50);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Apiculture', 'Apiculture', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 51);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Livestock Farming', 'Livestock Farming', 'Vocational Certificate', null, 'FSLC or CEP', 'FSLC ou CEP', 150000, null, '[]'::jsonb, false, true, 52);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Agricultural Mechanisation', 'Agricultural Mechanisation', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 53);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Pisciculture', 'Pisciculture', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 54);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Agro-Food Processing', 'Agro-Food Processing', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 55);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-agro')::uuid, 'Agricultural Project Management', 'Agricultural Project Management', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 250000, null, '[]'::jsonb, false, true, 56);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Office Automation', 'Office Automation', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 57);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Graphics Design', 'Graphics Design', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 58);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Computer Maintenance & Networking', 'Computer Maintenance & Networking', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 300000, null, '[]'::jsonb, false, true, 59);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Networks & Telecommunications', 'Networks & Telecommunications', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 300000, null, '[]'::jsonb, false, true, 60);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Web & App Design and Development', 'Web & App Design and Development', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 61);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Cloud Computing', 'Cloud Computing', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 500000, null, '[]'::jsonb, false, true, 62);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'IT Project Management', 'IT Project Management', 'Vocational Certificate', null, 'Bachelor / Licence Pro', 'Licence / Licence Pro', 400000, null, '[]'::jsonb, false, true, 63);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Electrical Wiring', 'Electrical Wiring', 'Vocational Certificate', null, 'CAP or GCE O/L', 'CAP ou GCE O/L', 250000, null, '[]'::jsonb, false, true, 64);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Electrotechnics', 'Electrotechnics', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 65);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Plumbing', 'Plumbing', 'Vocational Certificate', null, 'FSLC or CEP', 'FSLC ou CEP', 150000, null, '[]'::jsonb, false, true, 66);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Masonry', 'Masonry', 'Vocational Certificate', null, 'FSLC or CEP', 'FSLC ou CEP', 200000, null, '[]'::jsonb, false, true, 67);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Metal Constructions', 'Metal Constructions', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 68);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Auto-Mechanics', 'Auto-Mechanics', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 69);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-tech')::uuid, 'Topography', 'Topography', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 70);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-comm')::uuid, 'Multimedia Production', 'Multimedia Production', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 300000, null, '[]'::jsonb, false, true, 71);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-comm')::uuid, 'Radio & TV Broadcasting', 'Radio & TV Broadcasting', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 72);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-comm')::uuid, 'Rural & Urban Communication', 'Rural & Urban Communication', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 200000, null, '[]'::jsonb, false, true, 73);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-comm')::uuid, 'Translation & Interpretation', 'Translation & Interpretation', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 250000, null, '[]'::jsonb, false, true, 74);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPDD' limit 1), null, md5('ztf:field:vti-comm')::uuid, 'Film Production', 'Film Production', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 75);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'Paramedic', 'Paramedic', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 76);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'First-Aid & Emergency Care', 'First-Aid & Emergency Care', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 77);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'Hospital Attendant', 'Hospital Attendant', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 150000, null, '[]'::jsonb, false, true, 78);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'Dental Assistant', 'Dental Assistant', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 79);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'Physiotherapy Assistant', 'Physiotherapy Assistant', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 300000, null, '[]'::jsonb, false, true, 80);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'Pharmacy Technician', 'Pharmacy Technician', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 81);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'Medical Representative', 'Medical Representative', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 300000, null, '[]'::jsonb, false, true, 82);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-health')::uuid, 'Embalmer', 'Embalmer', 'Vocational Certificate', null, 'FSLC or CEP', 'FSLC ou CEP', 70000, null, '[]'::jsonb, false, true, 83);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-hum')::uuid, 'Sewing & Styling', 'Sewing & Styling', 'Vocational Certificate', null, 'FSLC or CEP', 'FSLC ou CEP', 100000, null, '[]'::jsonb, false, true, 84);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-hum')::uuid, 'Pastry Production', 'Pastry Production', 'Vocational Certificate', null, 'FSLC or CEP', 'FSLC ou CEP', 100000, null, '[]'::jsonb, false, true, 85);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-hum')::uuid, 'Tourism', 'Tourism', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 86);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-hum')::uuid, 'Hotel Management & Gastronomy', 'Hotel Management & Gastronomy', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 87);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-hum')::uuid, 'Humanitarian Administrator', 'Humanitarian Administrator', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 300000, null, '[]'::jsonb, false, true, 88);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-econ')::uuid, 'Banking & Insurance', 'Banking & Insurance', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 89);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-econ')::uuid, 'Computerized Accounting', 'Computerized Accounting', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 300000, null, '[]'::jsonb, false, true, 90);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-econ')::uuid, 'Human Resource Management', 'Human Resource Management', 'Vocational Certificate', null, 'GCE A/L or BACC', 'GCE A/L ou BACC', 300000, null, '[]'::jsonb, false, true, 91);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-econ')::uuid, 'Marketing Commerce Sales', 'Marketing Commerce Sales', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 200000, null, '[]'::jsonb, false, true, 92);
  insert into public.cms_programs (institute_id, school_id, field_id, name_en, name_fr, level, duration_years, entry_requirement_en, entry_requirement_fr, tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
  values ((select id from public.cms_institutes where code_en = 'IFPSH' limit 1), null, md5('ztf:field:vti-econ')::uuid, 'Logistics & Transport', 'Logistics & Transport', 'Vocational Certificate', null, 'GCE O/L or BEPC', 'GCE O/L ou BEPC', 250000, null, '[]'::jsonb, false, true, 93);
end
$seed$;

commit;

select 'Migration 003 complete — ' || (select count(*) from public.cms_programs) || ' programmes' as result;


-- ═══════════════════════════════════════════════════════════════════════════
-- 004 — Site text & translations (idempotent)
--
-- Admins can override any interface text (menus, buttons, headings…) in any
-- of the 10 site languages from Admin → Site Text & Translations.
-- Rows here are merged over the built-in translation files at request time.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.site_translations (
  locale text not null,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (locale, key)
);

alter table public.site_translations enable row level security;

drop policy if exists public_read on public.site_translations;
create policy public_read on public.site_translations
  for select to anon, authenticated using (true);

drop policy if exists admin_write on public.site_translations;
create policy admin_write on public.site_translations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.site_translations to anon, authenticated;
grant insert, update, delete on public.site_translations to authenticated;

drop trigger if exists trg_site_translations_updated on public.site_translations;
create trigger trg_site_translations_updated before update on public.site_translations
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_audit on public.site_translations;
create trigger trg_audit after insert or update or delete on public.site_translations
  for each row execute function public.audit_change();

-- Automatic translation of page content for languages other than EN/FR (on by default).
insert into public.cms_site_settings (key, value, section)
select 'auto_translate', 'true', 'general'
where not exists (select 1 from public.cms_site_settings where key = 'auto_translate');

commit;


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


-- ═══════════════════════════════════════════════════════════════════════════
-- 006 — Qualification levels, AI assistant, mobile app settings (idempotent)
--
-- 1. cms_program_levels: the qualification levels offered (HND/BTS,
--    BTech/Licence Pro, MTech/Master Pro, MBA, Diploma, Vocational…), with
--    their English and French names. Edited in Admin → Academics → Levels.
-- 2. cms_programs.level_code: every programme row is ONE specialty at ONE
--    level, with its own fees. A specialty offered at HND and BTech has two
--    rows (same name, school and field), each with its own tuition.
-- 3. Existing rows are converted: "BSc" → BTech, "BSc / HND" → HND + BTech,
--    "BSc / MSc" → BTech + MTech. New level rows get NO fee (they differ per
--    level), so the site shows "contact admissions" until the admin sets it.
-- 4. chatbot_knowledge (extra Q&A the AI assistant uses) and chatbot_logs.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ─── 1. Levels ─────────────────────────────────────────────────────────────
create table if not exists public.cms_program_levels (
  code text primary key,
  short_en text not null,
  short_fr text not null,
  name_en text not null,
  name_fr text not null,
  description_en text,
  description_fr text,
  default_duration_years numeric,
  fee_period text not null default 'year',
  color text default 'blue',
  display_order int not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cms_program_levels_fee_period_check') then
    alter table public.cms_program_levels add constraint cms_program_levels_fee_period_check
      check (fee_period in ('year', 'programme'));
  end if;
end $$;

insert into public.cms_program_levels
  (code, short_en, short_fr, name_en, name_fr, description_en, description_fr, default_duration_years, fee_period, color, display_order)
values
  ('hnd', 'HND', 'BTS', 'Higher National Diploma', 'Brevet de Technicien Supérieur',
   'Two-year professional diploma after the GCE A-Level or Baccalauréat.',
   'Diplôme professionnel de deux ans après le Baccalauréat ou le GCE A-Level.', 2, 'year', 'teal', 1),
  ('btech', 'BTech', 'Licence Pro', 'Bachelor of Technology', 'Licence Professionnelle',
   'One-year professional bachelor''s degree after an HND/BTS.',
   'Licence professionnelle d’un an après un BTS/HND.', 1, 'year', 'blue', 2),
  ('mtech', 'MTech', 'Master Pro', 'Master of Technology', 'Master Professionnel',
   'Two-year professional master''s degree after a bachelor''s degree (BTech / Licence Pro).',
   'Master professionnel de deux ans après une licence (Licence Pro / BTech).', 2, 'year', 'indigo', 3),
  ('mba', 'MBA', 'MBA', 'Master of Business Administration', 'Master of Business Administration (MBA)',
   'Postgraduate management degree for graduates and professionals.',
   'Diplôme de troisième cycle en management pour diplômés et professionnels.', 2, 'year', 'purple', 4),
  ('diploma', 'Diploma', 'Diplôme', 'Professional Diploma', 'Diplôme Professionnel',
   null, null, 2, 'year', 'amber', 5),
  ('vocational', 'Vocational Certificate', 'Certificat Professionnel', 'Vocational Training Certificate', 'Certificat de Formation Professionnelle',
   null, null, 1, 'programme', 'green', 6)
on conflict (code) do nothing;

alter table public.cms_program_levels enable row level security;
drop policy if exists public_read on public.cms_program_levels;
create policy public_read on public.cms_program_levels for select to anon, authenticated using (true);
drop policy if exists admin_write on public.cms_program_levels;
create policy admin_write on public.cms_program_levels
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.cms_program_levels to anon, authenticated;
grant insert, update, delete on public.cms_program_levels to authenticated;

drop trigger if exists trg_cms_program_levels_updated on public.cms_program_levels;
create trigger trg_cms_program_levels_updated before update on public.cms_program_levels
  for each row execute function public.touch_updated_at();
drop trigger if exists trg_audit on public.cms_program_levels;
create trigger trg_audit after insert or update or delete on public.cms_program_levels
  for each row execute function public.audit_change();

-- ─── 2. Programme level code ──────────────────────────────────────────────
alter table public.cms_programs
  add column if not exists level_code text references public.cms_program_levels(code) on update cascade on delete set null;
create index if not exists cms_programs_level_code_idx on public.cms_programs (level_code);

-- ─── 3. Convert existing rows (only rows not yet converted) ────────────────
-- Second level for combined rows: copy the specialty WITHOUT fees.
insert into public.cms_programs
  (institute_id, school_id, field_id, name_en, name_fr, level, level_code, duration_years,
   entry_requirement_en, entry_requirement_fr, description_en, description_fr,
   tuition_fee_xaf, registration_fee_xaf, other_fees_json, is_online, is_active, display_order)
select p.institute_id, p.school_id, p.field_id, p.name_en, p.name_fr,
       case when p.level ~* 'msc' then 'MTech' else 'BTech' end,
       case when p.level ~* 'msc' then 'mtech' else 'btech' end,
       case when p.level ~* 'msc' then 2 else 1 end,
       null, null, p.description_en, p.description_fr,
       null, null, '[]'::jsonb, p.is_online, p.is_active, p.display_order
from public.cms_programs p
where p.level_code is null
  and p.level ~* '^\s*bsc\s*/\s*(hnd|msc)\s*$'
  and not exists (
    select 1 from public.cms_programs x
    where x.name_en = p.name_en and x.institute_id is not distinct from p.institute_id
      and x.level_code = case when p.level ~* 'msc' then 'mtech' else 'btech' end);

update public.cms_programs set level_code = 'hnd', level = 'HND', duration_years = coalesce(duration_years, 2)
  where level_code is null and (level ~* '^\s*bsc\s*/\s*hnd\s*$' or level ~* '^\s*(hnd|bts)\y');
update public.cms_programs set level_code = 'btech', level = 'BTech'
  where level_code is null and (level ~* '^\s*bsc' or level ~* 'btech|bachelor|licence');
update public.cms_programs set level_code = 'mtech', level = 'MTech'
  where level_code is null and level ~* 'msc|mtech|master';
update public.cms_programs set level_code = 'mba', level = 'MBA'
  where level_code is null and level ~* 'mba';
update public.cms_programs set level_code = 'diploma', level = 'Diploma'
  where level_code is null and level ~* 'diplom';
update public.cms_programs set level_code = 'vocational', level = 'Vocational Certificate'
  where level_code is null and level ~* 'vocation|certific|cqp|dqp';

-- ─── 4. AI assistant ───────────────────────────────────────────────────────
create table if not exists public.chatbot_knowledge (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  category text default 'general',
  is_active boolean not null default true,
  display_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.chatbot_knowledge enable row level security;
drop policy if exists public_read on public.chatbot_knowledge;
create policy public_read on public.chatbot_knowledge for select to anon, authenticated using (is_active or public.is_admin());
drop policy if exists admin_write on public.chatbot_knowledge;
create policy admin_write on public.chatbot_knowledge
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.chatbot_knowledge to anon, authenticated;
grant insert, update, delete on public.chatbot_knowledge to authenticated;
drop trigger if exists trg_chatbot_knowledge_updated on public.chatbot_knowledge;
create trigger trg_chatbot_knowledge_updated before update on public.chatbot_knowledge
  for each row execute function public.touch_updated_at();

-- Questions visitors ask (written by the server with the service key; admins read).
create table if not exists public.chatbot_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  locale text,
  page text,
  question text not null,
  answer text,
  source text
);
alter table public.chatbot_logs enable row level security;
drop policy if exists admin_read on public.chatbot_logs;
create policy admin_read on public.chatbot_logs for select to authenticated using (public.is_admin());
drop policy if exists admin_delete on public.chatbot_logs;
create policy admin_delete on public.chatbot_logs for delete to authenticated using (public.is_admin());
grant select, delete on public.chatbot_logs to authenticated;
create index if not exists chatbot_logs_created_idx on public.chatbot_logs (created_at desc);

-- ─── 5. Settings defaults ──────────────────────────────────────────────────
insert into public.cms_site_settings (key, value, section)
select k, v, s from (values
  ('chatbot_enabled', 'true', 'chatbot'),
  ('chatbot_name', 'ZTF Assistant', 'chatbot'),
  ('chatbot_welcome_en', 'Hello! I am the ZTF University assistant. Ask me about programmes, fees, admission, careers or how to use this site.', 'chatbot'),
  ('chatbot_welcome_fr', 'Bonjour ! Je suis l''assistant de ZTF University. Posez-moi vos questions sur les filières, les frais, l''admission, les carrières ou l''utilisation du site.', 'chatbot'),
  ('app_install_enabled', 'true', 'app'),
  ('android_apk_url', '', 'app')
) as d(k, v, s)
where not exists (select 1 from public.cms_site_settings c where c.key = d.k);

commit;


-- ═══════════════════════════════════════════════════════════════════════════
-- 007 — Stored translations of CMS content (idempotent)
--
-- Every English text stored in the CMS (programme names, descriptions, page
-- sections, news, settings…) is translated once per language and kept here,
-- keyed by a hash of the English source. Pages in es/de/pt/zh/ar/ko/nl/ru read
-- these instead of showing English. Admins can correct any translation in
-- Admin → Site Text & Translations → Content; corrected rows (is_manual) are
-- never overwritten. When the English text changes, a new row is created.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.cms_translations (
  locale text not null,
  source_hash text not null,
  source text not null,
  value text not null,
  provider text,
  is_manual boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (locale, source_hash)
);
create index if not exists cms_translations_updated_idx on public.cms_translations (updated_at desc);

alter table public.cms_translations enable row level security;
drop policy if exists public_read on public.cms_translations;
create policy public_read on public.cms_translations for select to anon, authenticated using (true);
drop policy if exists admin_write on public.cms_translations;
create policy admin_write on public.cms_translations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.cms_translations to anon, authenticated;
grant insert, update, delete on public.cms_translations to authenticated;

drop trigger if exists trg_cms_translations_updated on public.cms_translations;
create trigger trg_cms_translations_updated before update on public.cms_translations
  for each row execute function public.touch_updated_at();


commit;


-- ═══════════════════════════════════════════════════════════════════════════
-- 008 — AI providers with automatic failover (idempotent)
--
-- The website assistant (and AI translations) try these providers in priority
-- order. When one is rate-limited, out of credit, misconfigured or down it is
-- put on a cooldown and the next one answers. Managed in
-- Admin → AI Assistant & App → AI providers.
--
-- API keys are stored encrypted by the server (AES-256-GCM) and this table has
-- NO row-level-security policies: only the server (service role) can read or
-- write it — never the browser, not even an admin's.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.ai_providers (
  id text primary key,
  kind text not null check (kind in ('anthropic', 'gemini', 'openai')),
  label text not null,
  enabled boolean not null default false,
  priority integer not null default 10,
  model text not null default '',
  base_url text not null default '',
  api_key_enc text,                 -- encrypted; null = use the environment variable, if any
  max_tokens integer not null default 1500,
  daily_limit integer,              -- optional cap on requests per day (free tiers)
  -- live health, written by the server
  cooldown_until timestamptz,
  last_error text,
  last_error_at timestamptz,
  last_success_at timestamptz,
  success_count bigint not null default 0,
  failure_count bigint not null default 0,
  day date,
  day_count integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.ai_providers enable row level security;
-- Intentionally no policies: anon/authenticated get nothing.
revoke all on public.ai_providers from anon, authenticated;

insert into public.ai_providers (id, kind, label, enabled, priority, model, base_url) values
  ('anthropic', 'anthropic', 'Anthropic Claude', true, 1, 'claude-opus-5-5', ''),
  ('gemini', 'gemini', 'Google Gemini', true, 2, 'gemini-2.5-flash', ''),
  ('openai', 'openai', 'OpenAI', true, 3, 'gpt-4.1-mini', 'https://api.openai.com/v1'),
  ('backup', 'openai', 'Groq (free backup)', false, 4, 'llama-3.3-70b-versatile', 'https://api.groq.com/openai/v1')
on conflict (id) do nothing;

commit;


-- ═══════════════════════════════════════════════════════════════════════════
-- 009 — Two more free backup AI providers (idempotent)
--
-- Both use OpenAI-compatible APIs and only become active once an API key is
-- entered in Admin → AI Assistant & App → AI providers (or set as the
-- COARENA_API_KEY / OPENROUTER_API_KEY environment variable).
--   Coarena    — free key at https://coarena.ai/account/api (free models every day)
--   OpenRouter — free key at https://openrouter.ai/keys (models ending in ":free")
-- ═══════════════════════════════════════════════════════════════════════════

begin;

insert into public.ai_providers (id, kind, label, enabled, priority, model, base_url) values
  ('coarena', 'openai', 'Coarena (free)', true, 5, 'deepseek-v4-1-flash-1017', 'https://coarena.ai/api/v1'),
  ('openrouter', 'openai', 'OpenRouter (free models)', true, 6, 'google/gemma-4-31b-it:free', 'https://openrouter.ai/api/v1')
on conflict (id) do nothing;

commit;


-- ═══════════════════════════════════════════════════════════════════════════
-- 010 — Correct entry requirements per level (idempotent)
--
-- BTech / Licence Pro is a one-year top-up after an HND/BTS, and MTech /
-- Master Pro a two-year programme after a bachelor's degree, but some rows
-- still showed the HND entry level (GCE A/L or BACC) or nothing. Only those
-- rows are changed; any requirement the admin wrote by hand is kept.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

update public.cms_programs
set entry_requirement_en = 'HND / BTS (or equivalent) in a related field',
    entry_requirement_fr = 'BTS / HND (ou équivalent) dans un domaine connexe'
where level_code = 'btech'
  and (coalesce(trim(entry_requirement_en), '') = '' or entry_requirement_en ~* '^\s*GCE A/?L|BACC');

update public.cms_programs
set entry_requirement_en = 'BTech / Licence Pro or another bachelor''s degree in a related field',
    entry_requirement_fr = 'Licence Pro / BTech ou une autre licence dans un domaine connexe'
where level_code = 'mtech'
  and (coalesce(trim(entry_requirement_en), '') = '' or entry_requirement_en ~* '^\s*GCE A/?L|BACC|HND|BTS');

update public.cms_programs
set entry_requirement_en = 'A bachelor''s degree (BTech / Licence Pro or equivalent); professional experience is an advantage',
    entry_requirement_fr = 'Une licence (Licence Pro / BTech ou équivalent) ; une expérience professionnelle est un atout'
where level_code = 'mba'
  and (coalesce(trim(entry_requirement_en), '') = '' or entry_requirement_en ~* '^\s*GCE A/?L|BACC');

commit;


-- ═══════════════════════════════════════════════════════════════════════════
-- 011 — Careers: applications from part-time and full-time lecturers
--
-- Candidates apply on /careers. Their details go into job_applications and
-- their documents (ID card, CV, highest certificate, letter to the Rector)
-- into the PRIVATE bucket job-documents. Only admins can read either; the
-- public form writes through the server with the service role.
-- Safe to run more than once.
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.job_applications (
  id                    uuid primary key default gen_random_uuid(),
  reference             text unique not null default ('JOB-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  position_type         text not null check (position_type in ('part_time', 'full_time')),
  full_name             text not null,
  email                 text not null,
  phone                 text not null,
  whatsapp              text,
  gender                text,
  date_of_birth         date,
  nationality           text,
  city                  text,
  country               text,
  address               text,
  highest_qualification text not null,
  qualification_field   text,
  institution           text,
  domain_of_expertise   text not null,
  subjects              text,
  years_experience      integer check (years_experience between 0 and 70),
  teaching_experience   text,
  relevant_experience   text not null,
  publications          text,
  languages             text,
  availability          text,
  preferred_institute   text,
  expected_start        text,
  linkedin_url          text,
  other_info            text,
  letter_text           text,
  id_card_path          text,
  cv_path               text,
  certificate_path      text,
  letter_path           text,
  status                text not null default 'new'
                        check (status in ('new', 'reviewing', 'shortlisted', 'interview', 'hired', 'rejected')),
  admin_notes           text,
  reviewed_at           timestamptz,
  locale                text,
  source_ip_hash        text
);

-- Set once the candidate's browser has finished uploading the documents.
alter table public.job_applications add column if not exists completed_at timestamptz;

create index if not exists job_applications_created_idx on public.job_applications (created_at desc);
create index if not exists job_applications_status_idx on public.job_applications (status);

alter table public.job_applications enable row level security;
drop policy if exists "job applications admin all" on public.job_applications;
create policy "job applications admin all" on public.job_applications for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Keep updated_at current and record changes in the audit log like other tables.
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists job_applications_touch on public.job_applications;
create trigger job_applications_touch before update on public.job_applications
  for each row execute function public.touch_updated_at();

do $$
begin
  if exists (select 1 from pg_proc where proname = 'audit_change' and pronamespace = 'public'::regnamespace) then
    execute 'drop trigger if exists audit_job_applications on public.job_applications';
    execute 'create trigger audit_job_applications after update or delete on public.job_applications
             for each row execute function public.audit_change()';
  end if;
end $$;

-- Private bucket for candidates' documents (10 MB per file).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-documents', 'job-documents', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "job docs admin read" on storage.objects;
drop policy if exists "job docs admin delete" on storage.objects;
create policy "job docs admin read" on storage.objects for select to authenticated
  using (bucket_id = 'job-documents' and public.is_admin());
create policy "job docs admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'job-documents' and public.is_admin());

-- Settings (only inserted when missing, so the admin's values are kept).
insert into public.cms_site_settings (key, value)
values ('jobs_open', 'true'),
       ('jobs_external_url', ''),
       ('jobs_external_label', ''),
       ('jobs_notify_email', '')
on conflict (key) do nothing;

commit;


-- ═══════════════════════════════════════════════════════════════════════════
-- 012 — Larger document limits (idempotent)
--
-- Documents are uploaded by the browser straight to storage with signed links,
-- so they are no longer limited by the website's request size. Phone scans of
-- certificates are often 5–15 MB.
--   application-documents (student admission): 10 MB per file
--   job-documents (lecturer applications):      20 MB per file
-- ═══════════════════════════════════════════════════════════════════════════

update storage.buckets set file_size_limit = 10485760 where id = 'application-documents';
update storage.buckets set file_size_limit = 20971520 where id = 'job-documents';
