/**
 * Server-side CMS data access for the public website.
 *
 * Every function:
 *   - reads from Supabase with the public (anon) client, so RLS applies;
 *   - never throws — on any error or empty table it returns built-in defaults,
 *     so the site keeps rendering even if the database is unreachable.
 *
 * Pages using these functions set `export const revalidate = 60`, so admin
 * edits appear within a minute (or immediately via the admin "Publish" button,
 * which calls /api/admin/revalidate).
 */
import { cache } from 'react';
import { getLocale } from 'next-intl/server';
import { isMtLocale, localizeDeep } from '@/lib/i18n/translate';
import { createPublicClient } from '@/lib/supabase/public';
import {
  SEED_INSTITUTES, SEED_SCHOOLS, SEED_VOCATIONAL_FIELDS, SEED_PROGRAMS,
} from '@/data/academic';
import { FALLBACK_POSTS } from '@/data/blog';
import { numberLocale } from './format';
import { DEFAULT_LEVELS, levelCodeFromLabel, parseLevelRow, type Level } from './levels';
import { DEFAULT_SETTINGS, DEFAULT_STATS, DEFAULT_PARTNERS, SOCIAL_PLATFORMS } from './defaults';
import type {
  AcademicStructure, Ad, Announcement, BlogPostSummary, FacultyMember, FeeItem, Field,
  GalleryImage, HomeStat, Institute, InstituteKind, Partner, Program, School, Settings, SocialLink,
} from './types';

export type Row = Record<string, unknown>;

const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : v == null ? d : String(v));
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const bool = (v: unknown, d = false): boolean => (typeof v === 'boolean' ? v : v == null ? d : v === 'true');
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(x => str(x)).filter(Boolean) : []);

async function safeSelect(table: string, build?: (q: ReturnType<NonNullable<ReturnType<typeof createPublicClient>>['from']>) => unknown): Promise<Row[] | null> {
  const supabase = createPublicClient();
  if (!supabase) return null;
  try {
    const base = supabase.from(table);
    const query = (build ? build(base) : base.select('*')) as PromiseLike<{ data: Row[] | null; error: unknown }>;
    const { data, error } = await query;
    if (error) return null;
    return data ?? [];
  } catch {
    return null;
  }
}

// ─── Settings ────────────────────────────────────────────────────────────────

export const getSettingsRaw = cache(async (): Promise<Settings> => {
  const rows = await safeSelect('cms_site_settings', q => q.select('key, value'));
  const merged: Settings = { ...DEFAULT_SETTINGS };
  if (rows) {
    for (const r of rows) {
      const key = str(r.key);
      const value = str(r.value);
      if (key && value !== '') merged[key] = value;
    }
    // Legacy keys written by older admin pages / seeds.
    const legacy = Object.fromEntries(rows.map(r => [str(r.key), str(r.value)]));
    if (!legacy.phone_numbers && (legacy.contact_phone_1 || legacy.contact_phone_2)) {
      merged.phone_numbers = JSON.stringify([legacy.contact_phone_1, legacy.contact_phone_2].filter(Boolean));
    }
    if (!legacy.address_en && legacy.contact_address) merged.address_en = legacy.contact_address;
    if (!legacy.email_main && legacy.contact_email) merged.email_main = legacy.contact_email;
    if (!legacy.admissions_open && legacy.admission_open) merged.admissions_open = legacy.admission_open;
  }
  return merged;
});

export function t(settings: Settings, key: string, locale: string): string {
  const fr = settings[`${key}_fr`];
  const en = settings[`${key}_en`];
  return (locale === 'fr' ? fr || en : en) || settings[key] || '';
}

export function getPhones(settings: Settings): string[] {
  const raw = settings.phone_numbers || '';
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
  } catch { /* plain text */ }
  return raw.split(/[\n,|]/).map(s => s.trim()).filter(Boolean);
}

export function whatsappHref(settings: Settings): string {
  const digits = (settings.whatsapp_number || '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : '';
}

export function formatFee(amount: number | null | undefined, locale: string): string {
  if (amount === null || amount === undefined) return '';
  return new Intl.NumberFormat(numberLocale(locale)).format(amount);
}

export function getHomeStats(settings: Settings): HomeStat[] {
  try {
    const parsed = JSON.parse(settings.homepage_stats || '');
    if (Array.isArray(parsed) && parsed.length) {
      return parsed.map((s: Row) => ({
        label_en: str(s.label_en), label_fr: str(s.label_fr), value: str(s.value), icon: str(s.icon),
      }));
    }
  } catch { /* default */ }
  return DEFAULT_STATS;
}

// ─── Academic structure ─────────────────────────────────────────────────────

const colorFromClass = (cls: string, fallback: string) => cls.match(/(?:border|text|bg)-([a-z]+)-/)?.[1] || fallback;

function fallbackAcademic(): AcademicStructure {
  const institutes: Institute[] = SEED_INSTITUTES.map((i, idx) => ({
    id: i.key, code_en: i.code_en, code_fr: i.code_fr, name_en: i.name_en, name_fr: i.name_fr,
    description_en: i.description_en, description_fr: i.description_fr, icon: i.icon,
    color: i.color, kind: i.kind, display_order: idx + 1,
  }));
  const schools: School[] = SEED_SCHOOLS.map((s, idx) => ({
    id: s.key, institute_id: s.institute, name_en: s.name_en, name_fr: s.name_fr,
    description_en: s.description_en || '', description_fr: s.description_fr || '', icon: s.icon, display_order: idx + 1,
  }));
  const fields: Field[] = [
    ...SEED_SCHOOLS.flatMap(s => s.fields.map((fl, idx) => ({
      id: `${s.key}-f${idx}`, institute_id: s.institute, school_id: s.key,
      name_en: fl.en, name_fr: fl.fr || fl.en, display_order: idx + 1,
    }))),
    ...SEED_VOCATIONAL_FIELDS.map((fl, idx) => ({
      id: fl.key, institute_id: fl.institute, school_id: null, name_en: fl.name_en, name_fr: fl.name_fr, display_order: idx + 1,
    })),
  ];
  const programs: Program[] = SEED_PROGRAMS.map((p, idx) => ({
    id: `p${idx}`, institute_id: p.institute, school_id: p.school || null, field_id: p.field || null,
    name_en: p.name_en, name_fr: p.name_fr || p.name_en, level: p.level, level_code: levelCodeFromLabel(p.level), duration_years: p.duration_years ?? null,
    entry_requirement_en: p.entry_en || '', entry_requirement_fr: p.entry_fr || p.entry_en || '',
    description_en: '', description_fr: '', tuition_fee_xaf: p.tuition, registration_fee_xaf: null,
    other_fees: [], fee_notes_en: '', fee_notes_fr: '', is_online: !!p.online, display_order: idx + 1,
  }));
  return { institutes, schools, fields, programs, levels: DEFAULT_LEVELS, source: 'fallback' };
}

function parseFees(v: unknown): FeeItem[] {
  let raw = v;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x: Row) => ({ label_en: str(x.label_en || x.label), label_fr: str(x.label_fr), amount: num(x.amount) ?? 0 }))
    .filter(x => x.label_en && x.amount > 0);
}

export const getAcademicStructureRaw = cache(async (): Promise<AcademicStructure> => {
  const order = (q: ReturnType<NonNullable<ReturnType<typeof createPublicClient>>['from']>) =>
    q.select('*').eq('is_active', true).order('display_order', { ascending: true });
  const [instRows, schoolRows, fieldRows, programRows, levelRows] = await Promise.all([
    safeSelect('cms_institutes', order),
    safeSelect('cms_schools', order),
    safeSelect('cms_fields', order),
    safeSelect('cms_programs', order),
    safeSelect('cms_program_levels', order),
  ]);

  // Use the database only once the structure has actually been seeded.
  if (!instRows || !programRows || !schoolRows || instRows.length === 0 || programRows.length === 0) {
    return fallbackAcademic();
  }

  const institutes: Institute[] = instRows.map(r => {
    const code = str(r.code_en);
    const kind = (str(r.kind) as InstituteKind) ||
      (bool(r.is_standalone) ? 'standalone_school' : code.startsWith('IFP') ? 'vocational' : 'higher_institute');
    return {
      id: str(r.id), code_en: code, code_fr: str(r.code_fr, code), name_en: str(r.name_en), name_fr: str(r.name_fr) || str(r.name_en),
      description_en: str(r.description_en), description_fr: str(r.description_fr) || str(r.description_en),
      icon: str(r.icon, '🎓'), color: colorFromClass(str(r.color_class), 'amber'), kind, display_order: num(r.display_order) ?? 0,
    };
  });
  const schools: School[] = schoolRows.map(r => ({
    id: str(r.id), institute_id: str(r.institute_id), name_en: str(r.name_en), name_fr: str(r.name_fr) || str(r.name_en),
    description_en: str(r.description_en), description_fr: str(r.description_fr) || str(r.description_en),
    icon: str(r.icon, '📚'), display_order: num(r.display_order) ?? 0,
  }));
  const schoolInstitute = new Map(schools.map(s => [s.id, s.institute_id]));
  const fields: Field[] = (fieldRows || []).map(r => ({
    id: str(r.id), school_id: r.school_id ? str(r.school_id) : null,
    institute_id: r.institute_id ? str(r.institute_id) : (r.school_id ? schoolInstitute.get(str(r.school_id)) || null : null),
    name_en: str(r.name_en), name_fr: str(r.name_fr) || str(r.name_en), display_order: num(r.display_order) ?? 0,
  }));
  const fieldMap = new Map(fields.map(fl => [fl.id, fl]));
  const programs: Program[] = programRows.map(r => {
    const schoolId = r.school_id ? str(r.school_id) : null;
    const fieldId = r.field_id ? str(r.field_id) : null;
    const instituteId = r.institute_id ? str(r.institute_id)
      : schoolId ? schoolInstitute.get(schoolId) || null
      : fieldId ? fieldMap.get(fieldId)?.institute_id || null : null;
    return {
      id: str(r.id), institute_id: instituteId, school_id: schoolId, field_id: fieldId,
      name_en: str(r.name_en), name_fr: str(r.name_fr) || str(r.name_en), level: str(r.level),
      level_code: str(r.level_code) || levelCodeFromLabel(str(r.level)),
      duration_years: num(r.duration_years),
      entry_requirement_en: str(r.entry_requirement_en), entry_requirement_fr: str(r.entry_requirement_fr) || str(r.entry_requirement_en),
      description_en: str(r.description_en), description_fr: str(r.description_fr) || str(r.description_en),
      tuition_fee_xaf: num(r.tuition_fee_xaf), registration_fee_xaf: num(r.registration_fee_xaf),
      other_fees: parseFees(r.other_fees_json),
      fee_notes_en: str(r.fee_notes_en), fee_notes_fr: str(r.fee_notes_fr) || str(r.fee_notes_en), is_online: bool(r.is_online), display_order: num(r.display_order) ?? 0,
    };
  });
  const levels: Level[] = levelRows && levelRows.length ? levelRows.map(parseLevelRow) : DEFAULT_LEVELS;
  return { institutes, schools, fields, programs, levels, source: 'database' };
});

// ─── Social links ───────────────────────────────────────────────────────────

export const getSocialLinks = cache(async (): Promise<SocialLink[]> => {
  const rows = await safeSelect('cms_social_links', q =>
    q.select('*').eq('is_active', true).order('display_order', { ascending: true }));
  if (rows && rows.length) {
    return rows.filter(r => str(r.url)).map(r => ({
      id: str(r.id), platform: str(r.platform, 'website'), label: str(r.label) || str(r.platform),
      url: str(r.url), handle: str(r.handle),
      show_in_header: bool(r.show_in_header), show_in_footer: bool(r.show_in_footer, true),
      show_floating: bool(r.show_floating), show_on_contact: bool(r.show_on_contact, true),
      display_order: num(r.display_order) ?? 0,
    }));
  }
  // Fallback: the *_url keys from Site Settings.
  const settings = await getSettingsRaw();
  return SOCIAL_PLATFORMS
    .map((p, idx) => ({ p, idx, url: settings[`${p.key}_url`] || '' }))
    .filter(x => x.url)
    .map(({ p, idx, url }) => ({
      id: p.key, platform: p.key, label: p.label, url, handle: '',
      show_in_header: false, show_in_footer: true, show_floating: false, show_on_contact: true, display_order: idx,
    }));
});

// ─── Publicity / ads ────────────────────────────────────────────────────────

export const getAdsRaw = cache(async (): Promise<Ad[]> => {
  const now = new Date().toISOString();
  const rows = await safeSelect('cms_ads', q =>
    q.select('*').eq('is_active', true).order('display_order', { ascending: true }));
  const ads: Ad[] = (rows || [])
    .filter(r => (!r.starts_at || str(r.starts_at) <= now) && (!r.ends_at || str(r.ends_at) > now))
    .map(r => ({
      id: str(r.id), title_en: str(r.title_en), title_fr: str(r.title_fr) || str(r.title_en),
      body_en: str(r.body_en), body_fr: str(r.body_fr) || str(r.body_en), image_url: str(r.image_url),
      link_url: str(r.link_url), cta_label_en: str(r.cta_label_en), cta_label_fr: str(r.cta_label_fr) || str(r.cta_label_en),
      placement: str(r.placement, 'home_middle') as Ad['placement'], pages: arr(r.pages),
      theme: str(r.theme, 'gold'), open_in_new_tab: bool(r.open_in_new_tab), display_order: num(r.display_order) ?? 0,
    }));

  // Legacy announcement bar from Site Settings → Home page.
  if (!ads.some(a => a.placement === 'announcement_bar')) {
    const s = await getSettingsRaw();
    if (s.announcement_enabled === 'true' && s.announcement_text_en) {
      ads.unshift({
        id: 'legacy-announcement', title_en: s.announcement_text_en, title_fr: s.announcement_text_fr || s.announcement_text_en,
        body_en: '', body_fr: '', image_url: '', link_url: s.announcement_link || '/admission/apply',
        cta_label_en: '', cta_label_fr: '', placement: 'announcement_bar', pages: [],
        theme: s.announcement_type || 'success', open_in_new_tab: false, display_order: 0,
      });
    }
  }
  return ads;
});

export function adsFor(ads: Ad[], placement: Ad['placement'], page?: string): Ad[] {
  return ads.filter(a => a.placement === placement && (!page || a.pages.length === 0 || a.pages.includes(page)));
}

export const getAnnouncementsRaw = cache(async (): Promise<Announcement[]> => {
  const now = new Date().toISOString();
  const rows = await safeSelect('cms_announcements', q =>
    q.select('*').eq('is_active', true).eq('show_on_home', true).order('created_at', { ascending: false }));
  return (rows || [])
    .filter(r => !r.expires_at || str(r.expires_at) > now)
    .map(r => ({
      id: str(r.id), title_en: str(r.title_en), title_fr: str(r.title_fr) || str(r.title_en),
      content_en: str(r.content_en), content_fr: str(r.content_fr) || str(r.content_en),
      type: (str(r.type, 'info') as Announcement['type']),
    }));
});

// ─── Partners ───────────────────────────────────────────────────────────────

export const getPartners = cache(async (): Promise<Partner[]> => {
  const rows = await safeSelect('cms_partners', q =>
    q.select('*').eq('is_active', true).order('display_order', { ascending: true }));
  if (rows && rows.length) {
    return rows.map(r => ({ id: str(r.id), name: str(r.name), logo_url: str(r.logo_url), website_url: str(r.website_url) }));
  }
  return DEFAULT_PARTNERS.map(name => ({ id: name, name, logo_url: '', website_url: '' }));
});

// ─── Blog ───────────────────────────────────────────────────────────────────

function mapPost(r: Row): BlogPostSummary {
  return {
    id: str(r.id), slug: str(r.slug), title_en: str(r.title_en), title_fr: str(r.title_fr) || str(r.title_en),
    excerpt_en: str(r.excerpt_en), excerpt_fr: str(r.excerpt_fr) || str(r.excerpt_en),
    content_en: str(r.content_en), content_fr: str(r.content_fr) || str(r.content_en),
    cover_image: str(r.cover_image) || '/images/4.jpg', author_name: str(r.author_name, 'ZTF University Institute'),
    category: str(r.category, 'news'), published_at: str(r.published_at) || str(r.created_at),
    read_time_minutes: num(r.read_time_minutes) ?? 3, is_featured: bool(r.is_featured),
  };
}

export const getBlogPostsRaw = cache(async (): Promise<BlogPostSummary[]> => {
  const rows = await safeSelect('cms_blog_posts', q =>
    q.select('*').eq('is_published', true).order('published_at', { ascending: false, nullsFirst: false }));
  if (rows && rows.length) return rows.map(mapPost);
  return FALLBACK_POSTS;
});

export const getBlogPost = cache(async (slug: string): Promise<BlogPostSummary | null> => {
  const posts = await getBlogPosts();
  return posts.find(p => p.slug === slug) ?? null;
});

// ─── Faculty ────────────────────────────────────────────────────────────────

export const getFacultyRaw = cache(async (): Promise<FacultyMember[]> => {
  const rows = await safeSelect('cms_faculty', q =>
    q.select('*').eq('is_active', true).order('display_order', { ascending: true }));
  return (rows || []).map(r => {
    let quals: string[] = [];
    if (Array.isArray(r.qualifications)) quals = arr(r.qualifications);
    else if (typeof r.qualifications === 'string') quals = r.qualifications.split('\n').filter(Boolean);
    return {
      id: str(r.id), full_name: str(r.full_name), title: str(r.title), role: str(r.role), department: str(r.department),
      bio_en: str(r.bio_en), bio_fr: str(r.bio_fr) || str(r.bio_en), photo_url: str(r.photo_url), email: str(r.email),
      specializations: arr(r.specializations), qualifications: quals,
      publications_count: num(r.publications_count) ?? 0, is_featured: bool(r.is_featured),
    };
  });
});

// ─── Gallery ────────────────────────────────────────────────────────────────

export const getGalleryRaw = cache(async (): Promise<GalleryImage[] | null> => {
  const rows = await safeSelect('cms_gallery', q => q.select('*').order('display_order', { ascending: true }));
  if (!rows || rows.length === 0) return null;
  return rows.filter(r => str(r.image_url) && r.is_active !== false).map(r => ({
    id: str(r.id), image_url: str(r.image_url), title_en: str(r.title_en), title_fr: str(r.title_fr) || str(r.title_en),
    category: str(r.category, 'campus'), description_en: str(r.description_en), description_fr: str(r.description_fr) || str(r.description_en),
  }));
});

// ─── Page content (About, Privacy, Terms…) ─────────────────────────────────

export const getPageContentRaw = cache(async (page: string): Promise<Record<string, { en: string; fr: string }>> => {
  const rows = await safeSelect('cms_page_content', q => q.select('*').eq('page', page));
  const out: Record<string, { en: string; fr: string }> = {};
  for (const r of rows || []) {
    const key = [str(r.section), str(r.key)].filter(Boolean).join('.');
    out[key] = { en: str(r.content_en) || str(r.content), fr: str(r.content_fr) || str(r.content_en) || str(r.content) };
  }
  return out;
});

// ─── Hero sections ──────────────────────────────────────────────────────────

export interface HeroData {
  title_en: string; title_fr: string; subtitle_en: string; subtitle_fr: string;
  background_image: string; overlay_opacity: number; object_position: string;
  slideshow: string[]; interval_ms: number;
}

export const getHeroRaw = cache(async (pageKey: string): Promise<HeroData | null> => {
  const rows = await safeSelect('cms_hero_sections', q => q.select('*').eq('page_key', pageKey).limit(1));
  const r = rows?.[0];
  if (!r || r.is_active === false) return null;
  const slides = Array.isArray(r.slideshow_images)
    ? (r.slideshow_images as Row[]).map(s => str(s?.url ?? s)).filter(Boolean)
    : [];
  return {
    title_en: str(r.title_en), title_fr: str(r.title_fr) || str(r.title_en),
    subtitle_en: str(r.subtitle_en), subtitle_fr: str(r.subtitle_fr) || str(r.subtitle_en),
    background_image: str(r.background_image), overlay_opacity: num(r.overlay_opacity) ?? 0.6,
    object_position: str(r.object_position, 'center'),
    slideshow: bool(r.enable_slideshow) ? slides : [], interval_ms: num(r.slideshow_interval_ms) ?? 6000,
  };
});

// ─── Media videos (Admin → Social media → Videos) ───────────────────────────

export interface MediaVideo { id: string; title_en: string; title_fr: string }

/** Extract a YouTube video id from a URL or bare id. */
export function youtubeId(input: string): string {
  const s = (input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/);
  return m ? m[1] : '';
}

export function getMediaVideos(settings: Settings): MediaVideo[] {
  try {
    const parsed = JSON.parse(settings.media_videos || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((v: Row) => ({ id: youtubeId(str(v.url ?? v.id)), title_en: str(v.title_en), title_fr: str(v.title_fr) || str(v.title_en) }))
      .filter(v => v.id);
  } catch { return []; }
}

/** Structured page sections saved by the admin editors (cms_page_content.data JSON). */
export const getPageDataRaw = cache(async (page: string): Promise<Record<string, Row>> => {
  const rows = await safeSelect('cms_page_content', q => q.select('section, data').eq('page', page));
  const out: Record<string, Row> = {};
  for (const r of rows || []) {
    let d = r.data as unknown;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = null; } }
    if (d && typeof d === 'object') out[str(r.section)] = d as Row;
  }
  return out;
});

// ─── Research publications (Admin → Research) ───────────────────────────────

export interface ResearchItem {
  id: string; title_en: string; title_fr: string; abstract_en: string; abstract_fr: string;
  authors: string; category: string; journal: string; doi: string; pdf_url: string; date: string;
}

export const getResearchRaw = cache(async (): Promise<ResearchItem[]> => {
  const rows = await safeSelect('cms_research', q => q.select('*').order('publication_date', { ascending: false, nullsFirst: false }));
  return (rows || []).filter(r => r.is_active !== false).map(r => ({
    id: str(r.id), title_en: str(r.title_en), title_fr: str(r.title_fr) || str(r.title_en),
    abstract_en: str(r.abstract_en), abstract_fr: str(r.abstract_fr) || str(r.abstract_en),
    authors: Array.isArray(r.authors) ? arr(r.authors).join(', ') : str(r.authors),
    category: str(r.category), journal: str(r.journal) || str(r.journal_name),
    doi: str(r.doi) || str(r.doi_url), pdf_url: str(r.pdf_url), date: str(r.publication_date) || str(r.published_date),
  }));
});

// ─── Localised getters (es, de, pt, zh, ar, ko, nl, ru get translated *_en texts) ───

/** Single-language settings shown to visitors: translated like the *_en ones. */
const SETTINGS_TEXT_KEYS = ['address', 'office_hours', 'footer_about', 'copyright_text'];
export const getSettings = cache(async (): Promise<Settings> => {
  const raw = await getSettingsRaw();
  const s: Settings = { ...raw };
  for (const k of SETTINGS_TEXT_KEYS) if (!s[`${k}_en`] && s[k]) s[`${k}_en`] = s[k];
  return localize(s);
});
export const getAcademicStructure = cache(async (): Promise<AcademicStructure> => localize(await getAcademicStructureRaw()));
export const getAds = cache(async (): Promise<Ad[]> => localize(await getAdsRaw()));
export const getAnnouncements = cache(async (): Promise<Announcement[]> => localize(await getAnnouncementsRaw()));
export const getBlogPosts = cache(async (): Promise<BlogPostSummary[]> => localize(await getBlogPostsRaw()));
export const getFaculty = cache(async (): Promise<FacultyMember[]> => localize(await getFacultyRaw()));
export const getGallery = cache(async (): Promise<GalleryImage[] | null> => localize(await getGalleryRaw()));
export const getPageContent = cache(async (page: string): Promise<Record<string, { en: string; fr: string }>> => localize(await getPageContentRaw(page)));
export const getHero = cache(async (pageKey: string): Promise<HeroData | null> => localize(await getHeroRaw(pageKey)));
export const getPageData = cache(async (page: string): Promise<Record<string, Row>> => localize(await getPageDataRaw(page)));
export const getResearch = cache(async (): Promise<ResearchItem[]> => localize(await getResearchRaw()));

async function localize<T>(data: T): Promise<T> {
  let locale = 'en';
  try { locale = await getLocale(); } catch { return data; }
  if (!isMtLocale(locale)) return data;
  try { return await localizeDeep(data, locale); } catch { return data; }
}
