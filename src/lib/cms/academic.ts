import type { AcademicStructure, Field, Institute, Program, School } from './types';
import type { CatalogGroup } from '@/components/admission/ApplicationForm';
import { levelShort } from './levels';

/** Pure helpers over the academic structure — safe on server and client. */

export interface InstituteTree extends Institute {
  schools: (School & { fields: Field[]; programs: Program[] })[];
  /** Fields attached directly to the institute (vocational institutes). */
  fields: (Field & { programs: Program[] })[];
  programs: Program[];
}

export function buildTree(a: AcademicStructure): InstituteTree[] {
  return a.institutes.map(inst => {
    const instPrograms = a.programs.filter(p => p.institute_id === inst.id);
    const schools = a.schools
      .filter(s => s.institute_id === inst.id)
      .map(s => ({
        ...s,
        fields: a.fields.filter(f => f.school_id === s.id),
        programs: instPrograms.filter(p => p.school_id === s.id),
      }));
    const fields = a.fields
      .filter(f => f.institute_id === inst.id && !f.school_id)
      .map(f => ({ ...f, programs: instPrograms.filter(p => p.field_id === f.id) }));
    return { ...inst, schools, fields, programs: instPrograms };
  });
}

export function schoolName(a: AcademicStructure, p: Program, locale: string): string {
  const fr = locale === 'fr';
  const school = a.schools.find(s => s.id === p.school_id);
  if (school) return fr ? school.name_fr : school.name_en;
  const inst = a.institutes.find(i => i.id === p.institute_id);
  return inst ? (fr ? inst.name_fr : inst.name_en) : '';
}

export function instituteCode(a: AcademicStructure, p: Program, locale: string): string {
  const inst = a.institutes.find(i => i.id === p.institute_id);
  return inst ? (locale === 'fr' ? inst.code_fr : inst.code_en) : '';
}

/** Catalogue for the application form: one group per institute. */
export function buildCatalog(a: AcademicStructure): CatalogGroup[] {
  return a.institutes
    .map(inst => ({
      id: inst.id,
      label_en: `${inst.code_en} — ${inst.name_en}`,
      label_fr: `${inst.code_fr} — ${inst.name_fr}`,
      programs: a.programs
        .filter(p => p.institute_id === inst.id)
        .map(p => {
          const school = a.schools.find(s => s.id === p.school_id);
          const field = a.fields.find(f => f.id === p.field_id);
          return {
            id: p.id,
            name_en: p.name_en,
            name_fr: p.name_fr,
            level: levelShort(a.levels, p.level_code, 'en', p.level),
            level_fr: levelShort(a.levels, p.level_code, 'fr', p.level),
            tuition: p.tuition_fee_xaf,
            school_en: school?.name_en || field?.name_en || inst.name_en,
            school_fr: school?.name_fr || field?.name_fr || inst.name_fr,
          };
        }),
    }))
    .filter(g => g.programs.length > 0);
}

export const KIND_LABEL: Record<Institute['kind'], { en: string; fr: string }> = {
  higher_institute: { en: 'Higher Institute', fr: 'Institut Supérieur' },
  standalone_school: { en: 'Specialist School', fr: 'École Spécialisée' },
  vocational: { en: 'Vocational Training', fr: 'Formation Professionnelle' },
};

/** Static Tailwind class sets per colour (must be literal for the JIT). */
export const COLOR_CLASSES: Record<string, { border: string; bg: string; text: string; chip: string }> = {
  green: { border: 'border-green-400', bg: 'bg-green-50', text: 'text-green-700', chip: 'bg-green-100 text-green-800' },
  indigo: { border: 'border-indigo-400', bg: 'bg-indigo-50', text: 'text-indigo-700', chip: 'bg-indigo-100 text-indigo-800' },
  red: { border: 'border-red-400', bg: 'bg-red-50', text: 'text-red-700', chip: 'bg-red-100 text-red-800' },
  teal: { border: 'border-teal-400', bg: 'bg-teal-50', text: 'text-teal-700', chip: 'bg-teal-100 text-teal-800' },
  amber: { border: 'border-amber-400', bg: 'bg-amber-50', text: 'text-amber-700', chip: 'bg-amber-100 text-amber-800' },
  cyan: { border: 'border-cyan-400', bg: 'bg-cyan-50', text: 'text-cyan-700', chip: 'bg-cyan-100 text-cyan-800' },
  blue: { border: 'border-blue-400', bg: 'bg-blue-50', text: 'text-blue-700', chip: 'bg-blue-100 text-blue-800' },
  purple: { border: 'border-purple-400', bg: 'bg-purple-50', text: 'text-purple-700', chip: 'bg-purple-100 text-purple-800' },
  pink: { border: 'border-pink-400', bg: 'bg-pink-50', text: 'text-pink-700', chip: 'bg-pink-100 text-pink-800' },
  orange: { border: 'border-orange-400', bg: 'bg-orange-50', text: 'text-orange-700', chip: 'bg-orange-100 text-orange-800' },
  gray: { border: 'border-gray-300', bg: 'bg-gray-50', text: 'text-gray-700', chip: 'bg-gray-100 text-gray-800' },
};

export const colorOf = (c: string) => COLOR_CLASSES[c] || COLOR_CLASSES.amber;
