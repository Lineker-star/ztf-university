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
