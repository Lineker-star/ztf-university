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
