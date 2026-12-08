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
