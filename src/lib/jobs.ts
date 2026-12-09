import { z } from 'zod';

/** Careers module: shared by the public form, the API and the admin page. */

export const JOB_BUCKET = 'job-documents';
export const JOB_MAX_FILE = 20 * 1024 * 1024;
export const JOB_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export const JOB_EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export const JOB_DOCS = [
  { key: 'id_card', column: 'id_card_path', en: 'ID card (scan)', fr: "Carte d'identité (scan)", pdfOnly: false, required: true },
  { key: 'cv', column: 'cv_path', en: 'Updated CV (PDF)', fr: 'CV à jour (PDF)', pdfOnly: true, required: true },
  { key: 'certificate', column: 'certificate_path', en: 'Highest academic certificate (scan)', fr: 'Diplôme le plus élevé (scan)', pdfOnly: false, required: true },
  { key: 'letter', column: 'letter_path', en: 'Application letter to the Rector (scan)', fr: 'Lettre de candidature au Recteur (scan)', pdfOnly: false, required: false },
] as const;
export type JobDocKey = (typeof JOB_DOCS)[number]['key'];

export const JOB_STATUSES = [
  { key: 'new', en: 'New', color: 'bg-yellow-100 text-yellow-800' },
  { key: 'reviewing', en: 'Reviewing', color: 'bg-blue-100 text-blue-800' },
  { key: 'shortlisted', en: 'Shortlisted', color: 'bg-indigo-100 text-indigo-800' },
  { key: 'interview', en: 'Interview', color: 'bg-purple-100 text-purple-800' },
  { key: 'hired', en: 'Hired', color: 'bg-green-100 text-green-800' },
  { key: 'rejected', en: 'Not retained', color: 'bg-red-100 text-red-800' },
] as const;

export const QUALIFICATIONS = [
  { value: 'PhD / Doctorate', en: 'PhD / Doctorate', fr: 'Doctorat / PhD' },
  { value: 'Master', en: "Master's degree", fr: 'Master' },
  { value: 'Engineer', en: 'Engineering degree', fr: "Diplôme d'ingénieur" },
  { value: 'Bachelor', en: "Bachelor's degree", fr: 'Licence' },
  { value: 'Professional certification', en: 'Professional certification', fr: 'Certification professionnelle' },
  { value: 'Other', en: 'Other', fr: 'Autre' },
] as const;

const text = (max: number) => z.string().trim().max(max);
const optional = (max: number) => text(max).optional().or(z.literal('')).transform(v => v || null);

export const jobApplicationSchema = z.object({
  position_type: z.enum(['part_time', 'full_time']),
  full_name: text(120).min(3),
  email: z.string().trim().toLowerCase().email().max(160),
  phone: text(40).min(6),
  whatsapp: optional(40),
  gender: optional(20),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')).transform(v => v || null),
  nationality: optional(80),
  city: optional(80),
  country: optional(80),
  address: optional(240),
  highest_qualification: text(80).min(2),
  qualification_field: optional(160),
  institution: optional(200),
  domain_of_expertise: text(200).min(2),
  subjects: optional(1000),
  years_experience: z.coerce.number().int().min(0).max(70).optional().nullable(),
  teaching_experience: optional(3000),
  relevant_experience: text(5000).min(20),
  publications: optional(3000),
  languages: optional(200),
  availability: optional(500),
  preferred_institute: optional(200),
  expected_start: optional(80),
  linkedin_url: z.string().trim().url().max(300).optional().or(z.literal('')).transform(v => v || null),
  other_info: optional(3000),
  letter_text: optional(8000),
  locale: optional(5),
});
export type JobApplicationInput = z.input<typeof jobApplicationSchema>;

/** What the browser says it will upload (checked before signed upload links are issued). */
export const jobFilesSchema = z.partialRecord(
  z.enum(['id_card', 'cv', 'certificate', 'letter']),
  z.object({ type: z.enum(JOB_FILE_TYPES), size: z.number().int().positive().max(JOB_MAX_FILE) }),
);

export const positionLabel = (t: string) => (t === 'full_time' ? 'Full-time lecturer' : 'Part-time lecturer');
