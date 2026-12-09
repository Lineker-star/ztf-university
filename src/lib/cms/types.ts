import type { InstituteKind } from '@/data/academic';
import type { Level } from './levels';

export type { InstituteKind };

export interface Institute {
  id: string;
  code_en: string;
  code_fr: string;
  name_en: string;
  name_fr: string;
  description_en: string;
  description_fr: string;
  icon: string;
  color: string;
  kind: InstituteKind;
  display_order: number;
}

export interface School {
  id: string;
  institute_id: string;
  name_en: string;
  name_fr: string;
  description_en: string;
  description_fr: string;
  icon: string;
  display_order: number;
}

export interface Field {
  id: string;
  institute_id: string | null;
  school_id: string | null;
  name_en: string;
  name_fr: string;
  display_order: number;
}

export interface FeeItem {
  label_en: string;
  label_fr?: string;
  amount: number;
}

export interface Program {
  id: string;
  institute_id: string | null;
  school_id: string | null;
  field_id: string | null;
  name_en: string;
  name_fr: string;
  /** Legacy display label (English). Prefer level_code + levelShort(). */
  level: string;
  level_code: string | null;
  duration_years: number | null;
  entry_requirement_en: string;
  entry_requirement_fr: string;
  description_en: string;
  description_fr: string;
  tuition_fee_xaf: number | null;
  registration_fee_xaf: number | null;
  other_fees: FeeItem[];
  fee_notes_en: string;
  fee_notes_fr: string;
  is_online: boolean;
  display_order: number;
}

export interface AcademicStructure {
  institutes: Institute[];
  schools: School[];
  fields: Field[];
  programs: Program[];
  levels: Level[];
  source: 'database' | 'fallback';
}

export interface SocialLink {
  id: string;
  platform: string;
  label: string;
  url: string;
  handle: string;
  show_in_header: boolean;
  show_in_footer: boolean;
  show_floating: boolean;
  show_on_contact: boolean;
  display_order: number;
}

export type AdPlacement =
  | 'announcement_bar'
  | 'popup'
  | 'home_after_hero'
  | 'home_middle'
  | 'home_before_footer'
  | 'page_top'
  | 'footer';

export interface Ad {
  id: string;
  title_en: string;
  title_fr: string;
  body_en: string;
  body_fr: string;
  image_url: string;
  link_url: string;
  cta_label_en: string;
  cta_label_fr: string;
  placement: AdPlacement;
  pages: string[];
  theme: string;
  open_in_new_tab: boolean;
  display_order: number;
}

export interface Partner {
  id: string;
  name: string;
  logo_url: string;
  website_url: string;
}

export interface BlogPostSummary {
  id: string;
  slug: string;
  title_en: string;
  title_fr: string;
  excerpt_en: string;
  excerpt_fr: string;
  content_en: string;
  content_fr: string;
  cover_image: string;
  author_name: string;
  category: string;
  published_at: string;
  read_time_minutes: number;
  is_featured: boolean;
}

export interface FacultyMember {
  id: string;
  full_name: string;
  title: string;
  role: string;
  department: string;
  bio_en: string;
  bio_fr: string;
  photo_url: string;
  email: string;
  specializations: string[];
  qualifications: string[];
  publications_count: number;
  is_featured: boolean;
}

export interface GalleryImage {
  id: string;
  image_url: string;
  title_en: string;
  title_fr: string;
  category: string;
  description_en: string;
  description_fr: string;
}

export interface HomeStat {
  label_en: string;
  label_fr: string;
  value: string;
  icon?: string;
}

export interface Announcement {
  id: string;
  title_en: string;
  title_fr: string;
  content_en: string;
  content_fr: string;
  type: 'info' | 'warning' | 'success' | 'urgent';
}

export type Settings = Record<string, string>;
