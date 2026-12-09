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
