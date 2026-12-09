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
