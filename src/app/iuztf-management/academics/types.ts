/** Raw database rows edited by the Academics admin module. */
export interface InstituteRow {
  id: string; code_en: string; code_fr: string; name_en: string; name_fr: string;
  description_en: string | null; description_fr: string | null; icon: string | null; color_class: string | null;
  kind: 'higher_institute' | 'standalone_school' | 'vocational' | null; is_standalone: boolean | null;
  display_order: number | null; is_active: boolean | null;
}
export interface SchoolRow {
  id: string; institute_id: string | null; name_en: string; name_fr: string;
  description_en: string | null; description_fr: string | null; icon: string | null;
  display_order: number | null; is_active: boolean | null;
}
export interface FieldRow {
  id: string; institute_id: string | null; school_id: string | null; name_en: string; name_fr: string;
  description_en: string | null; description_fr: string | null; display_order: number | null; is_active: boolean | null;
}
export interface FeeLine { label_en: string; label_fr: string; amount: number }
export interface ProgramRow {
  id: string; institute_id: string | null; school_id: string | null; field_id: string | null;
  name_en: string; name_fr: string; level: string | null; level_code?: string | null; duration_years: number | null;
  entry_requirement_en: string | null; entry_requirement_fr: string | null;
  description_en: string | null; description_fr: string | null;
  tuition_fee_xaf: number | null; registration_fee_xaf: number | null; other_fees_json: FeeLine[] | string | null;
  fee_notes_en: string | null; fee_notes_fr: string | null;
  is_online: boolean | null; is_active: boolean | null; is_featured: boolean | null; display_order: number | null;
}

export type { Level as LevelRow } from '@/lib/cms/levels';
import type { Level } from '@/lib/cms/levels';

export interface AcademicData {
  institutes: InstituteRow[]; schools: SchoolRow[]; fields: FieldRow[]; programs: ProgramRow[];
  levels: Level[];
  /** False until migration 006 has been run (no level table / level_code column yet). */
  levelsReady: boolean;
}

export const KINDS = [
  { value: 'higher_institute', label: 'Higher Institute' },
  { value: 'standalone_school', label: 'Professional School' },
  { value: 'vocational', label: 'Vocational Training Institute' },
];

export const COLORS = ['green', 'indigo', 'red', 'teal', 'amber', 'cyan', 'blue', 'purple', 'pink', 'orange', 'gray'];

export const colorName = (cls: string | null | undefined) => cls?.match(/(?:border|text|bg)-([a-z]+)-/)?.[1] || 'amber';

export function parseFeeLines(v: ProgramRow['other_fees_json']): FeeLine[] {
  let raw: unknown = v;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { return []; } }
  if (!Array.isArray(raw)) return [];
  return raw.map((x: Record<string, unknown>) => ({
    label_en: String(x.label_en ?? x.label ?? ''), label_fr: String(x.label_fr ?? ''), amount: Number(x.amount) || 0,
  }));
}

export const toNum = (v: string): number | null => {
  const n = Number(String(v).replace(/[\s,]/g, ''));
  return v.trim() === '' || !Number.isFinite(n) ? null : Math.round(n);
};
