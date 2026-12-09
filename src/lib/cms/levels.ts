/**
 * Qualification levels (HND/BTS, BTech/Licence Pro, MTech/Master Pro, MBA…).
 * Pure helpers — safe on server and client. The editable source of truth is the
 * cms_program_levels table (Admin → Academics → Levels); DEFAULT_LEVELS is used
 * until that table exists or when the database is unreachable.
 *
 * Naming rule: French pages use the French short name (BTS, Licence Pro,
 * Master Pro); every other language uses the English one (HND, BTech, MTech).
 */
export interface Level {
  code: string;
  short_en: string;
  short_fr: string;
  name_en: string;
  name_fr: string;
  description_en: string;
  description_fr: string;
  default_duration_years: number | null;
  fee_period: 'year' | 'programme';
  color: string;
  display_order: number;
  is_active: boolean;
}

export const DEFAULT_LEVELS: Level[] = [
  { code: 'hnd', short_en: 'HND', short_fr: 'BTS', name_en: 'Higher National Diploma', name_fr: 'Brevet de Technicien Supérieur',
    description_en: 'Two-year professional diploma after the GCE A-Level or Baccalauréat.',
    description_fr: 'Diplôme professionnel de deux ans après le Baccalauréat ou le GCE A-Level.',
    default_duration_years: 2, fee_period: 'year', color: 'teal', display_order: 1, is_active: true },
  { code: 'btech', short_en: 'BTech', short_fr: 'Licence Pro', name_en: 'Bachelor of Technology', name_fr: 'Licence Professionnelle',
    description_en: 'One-year professional bachelor’s degree after an HND/BTS.',
    description_fr: 'Licence professionnelle d’un an après un BTS/HND.',
    default_duration_years: 1, fee_period: 'year', color: 'blue', display_order: 2, is_active: true },
  { code: 'mtech', short_en: 'MTech', short_fr: 'Master Pro', name_en: 'Master of Technology', name_fr: 'Master Professionnel',
    description_en: 'Two-year professional master’s degree after a bachelor’s degree (BTech / Licence Pro).',
    description_fr: 'Master professionnel de deux ans après une licence (Licence Pro / BTech).',
    default_duration_years: 2, fee_period: 'year', color: 'indigo', display_order: 3, is_active: true },
  { code: 'mba', short_en: 'MBA', short_fr: 'MBA', name_en: 'Master of Business Administration', name_fr: 'Master of Business Administration (MBA)',
    description_en: 'Postgraduate management degree for graduates and professionals.',
    description_fr: 'Diplôme de troisième cycle en management pour diplômés et professionnels.',
    default_duration_years: 2, fee_period: 'year', color: 'purple', display_order: 4, is_active: true },
  { code: 'diploma', short_en: 'Diploma', short_fr: 'Diplôme', name_en: 'Professional Diploma', name_fr: 'Diplôme Professionnel',
    description_en: '', description_fr: '', default_duration_years: 2, fee_period: 'year', color: 'amber', display_order: 5, is_active: true },
  { code: 'vocational', short_en: 'Vocational Certificate', short_fr: 'Certificat Professionnel', name_en: 'Vocational Training Certificate', name_fr: 'Certificat de Formation Professionnelle',
    description_en: '', description_fr: '', default_duration_years: 1, fee_period: 'programme', color: 'green', display_order: 6, is_active: true },
];

/** Infer a level code from a legacy free-text label ("BSc", "BSc / HND", "HND"…). */
export function levelCodeFromLabel(label: string | null | undefined): string | null {
  const l = (label || '').toLowerCase().trim();
  if (!l) return null;
  if (/^(hnd|bts)\b/.test(l) || /bsc\s*\/\s*hnd/.test(l)) return 'hnd';
  if (/mba/.test(l)) return 'mba';
  if (/^bsc|btech|bachelor|licence/.test(l)) return 'btech';
  if (/msc|mtech|master/.test(l)) return 'mtech';
  if (/diplom/.test(l)) return 'diploma';
  if (/vocation|certific|cqp|dqp/.test(l)) return 'vocational';
  return null;
}

export function findLevel(levels: Level[], code: string | null | undefined): Level | undefined {
  return code ? levels.find(l => l.code === code) : undefined;
}

/** Short label for a level in the visitor's language (French → BTS / Licence Pro; others → HND / BTech). */
export function levelShort(levels: Level[], code: string | null | undefined, locale: string, fallback = ''): string {
  const lv = findLevel(levels, code);
  if (!lv) return fallback;
  return locale === 'fr' ? lv.short_fr || lv.short_en : lv.short_en;
}

export function levelFull(levels: Level[], code: string | null | undefined, locale: string, fallback = ''): string {
  const lv = findLevel(levels, code);
  if (!lv) return fallback;
  return locale === 'fr' ? lv.name_fr || lv.name_en : lv.name_en;
}

/** Bilingual label used in the admin ("HND / BTS"). */
export function levelAdminLabel(lv: Pick<Level, 'short_en' | 'short_fr'>): string {
  return lv.short_fr && lv.short_fr !== lv.short_en ? `${lv.short_en} / ${lv.short_fr}` : lv.short_en;
}

export const LEVEL_BADGE: Record<string, string> = {
  teal: 'bg-teal-100 text-teal-800', blue: 'bg-blue-100 text-blue-800', indigo: 'bg-indigo-100 text-indigo-800',
  purple: 'bg-purple-100 text-purple-800', amber: 'bg-amber-100 text-amber-800', green: 'bg-green-100 text-green-800',
  red: 'bg-red-100 text-red-800', pink: 'bg-pink-100 text-pink-800', orange: 'bg-orange-100 text-orange-800',
  cyan: 'bg-cyan-100 text-cyan-800', gray: 'bg-gray-100 text-gray-800',
};
export const levelBadgeClass = (lv?: Pick<Level, 'color'>) => LEVEL_BADGE[lv?.color || 'gray'] || LEVEL_BADGE.gray;

export function parseLevelRow(r: Record<string, unknown>): Level {
  const s = (v: unknown) => (v == null ? '' : String(v));
  const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
  return {
    code: s(r.code), short_en: s(r.short_en), short_fr: s(r.short_fr) || s(r.short_en),
    name_en: s(r.name_en), name_fr: s(r.name_fr) || s(r.name_en),
    description_en: s(r.description_en), description_fr: s(r.description_fr),
    default_duration_years: n(r.default_duration_years),
    fee_period: r.fee_period === 'programme' ? 'programme' : 'year',
    color: s(r.color) || 'gray', display_order: Number(r.display_order) || 0, is_active: r.is_active !== false,
  };
}
