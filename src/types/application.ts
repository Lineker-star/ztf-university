import { z } from 'zod';

const text = (min: number, max: number, msg: string) => z.string().trim().min(min, msg).max(max);
const optional = (max: number) => z.string().trim().max(max).optional();

/** Shared by the browser form AND the /api/applications route. */
export const applicationSchema = z.object({
  first_name: text(2, 80, 'First name is required'),
  last_name: text(2, 80, 'Last name is required'),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth is required'),
  gender: z.enum(['male', 'female', 'other']),
  nationality: text(2, 80, 'Nationality is required'),
  national_id: optional(60),
  email: z.string().trim().email('Valid email is required').max(200),
  phone: text(8, 30, 'Phone number is required'),
  whatsapp: optional(30),
  address: text(5, 300, 'Address is required'),
  city: optional(80),
  country: optional(80),
  previous_school: text(2, 200, 'Previous school is required'),
  highest_qualification: text(2, 120, 'Qualification is required'),
  gpa: optional(20),
  program_id: optional(60),
  program_applied: text(2, 200, 'Program is required'),
  school_applied: text(2, 250, 'School is required'),
  study_mode: z.enum(['on-campus', 'online', 'hybrid']),
  academic_year: z.string().max(20).default('2026-2027'),
  emergency_name: text(2, 120, 'Emergency contact name is required'),
  emergency_phone: text(8, 30, 'Emergency contact phone is required'),
  emergency_relation: text(2, 60, 'Emergency contact relation is required'),
  agreed_to_terms: z.literal(true, 'You must agree to the terms and conditions'),
  agreed_to_privacy: z.literal(true, 'You must agree to the privacy policy'),
});

export type ApplicationFormData = z.infer<typeof applicationSchema>;

export const STEP_FIELDS: Record<number, (keyof ApplicationFormData)[]> = {
  0: ['first_name', 'last_name', 'date_of_birth', 'gender', 'nationality'],
  1: ['email', 'phone', 'address'],
  2: ['previous_school', 'highest_qualification'],
  3: ['program_applied', 'school_applied', 'study_mode'],
  4: ['emergency_name', 'emergency_phone', 'emergency_relation'],
  5: ['agreed_to_terms', 'agreed_to_privacy'],
};
