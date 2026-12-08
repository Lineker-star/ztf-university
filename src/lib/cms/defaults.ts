import type { HomeStat, Settings } from './types';

/**
 * Default site settings. Every key here can be overridden from
 * Admin → Site Settings (table cms_site_settings). Missing keys fall back here,
 * so the site always renders sensible content.
 */
export const DEFAULT_SETTINGS: Settings = {
  site_name_en: 'ZTF University Institute',
  site_name_fr: 'Institut Universitaire ZTF',
  site_short_en: 'ZTF-UI · Bertoua, Cameroon',
  site_short_fr: 'IU-ZTF · Bertoua, Cameroun',
  site_tagline_en: 'Empowering World Innovators and Leaders for Global Impact',
  site_tagline_fr: 'Former les Innovateurs et Leaders Mondiaux pour un Impact Global',
  site_description_en:
    'A faith-integrated Christian university in Bertoua, Cameroon, founded on excellence, faith and service.',
  site_description_fr:
    "Une université chrétienne intégrant la foi à Bertoua, Cameroun, fondée sur l'excellence, la foi et le service.",
  logo_url: '/images/logo.png',
  copyright_text: '',

  phone_numbers: JSON.stringify(['(+237) 679 42 47 10', '(+237) 691 45 96 11', '(+237) 690 35 53 29']),
  email_main: 'info@ztfuniversity.com',
  email_secondary: 'ztfuniversityinstitute@gmail.com',
  address_en: 'Koumé – Bertoua, East Region, Cameroon',
  address_fr: 'Koumé – Bertoua, Région de l’Est, Cameroun',
  office_hours_en: 'Monday – Friday: 7:30 AM – 5:00 PM',
  office_hours_fr: 'Lundi – Vendredi : 7h30 – 17h00',
  whatsapp_number: '237679424710',
  maps_embed_url: '',

  facebook_url: 'https://www.facebook.com/ztfuniversityinstitute',
  instagram_url: '',
  youtube_url: '',
  tiktok_url: '',
  twitter_url: '',
  linkedin_url: '',

  academic_year: '2026-2027',
  admissions_open: 'true',
  application_deadline: '',
  preregistration_fee: '35000',
  registration_fee: '35000',
  fee_currency: 'XAF',
  fees_note_en:
    'Fees are per academic year unless stated otherwise. A non-refundable pre-registration fee applies to all applicants.',
  fees_note_fr:
    "Les frais sont annuels sauf indication contraire. Des frais de préinscription non remboursables s'appliquent à tous les candidats.",

  announcement_enabled: 'false',
  announcement_text_en: '',
  announcement_text_fr: '',
  announcement_type: 'success',
  announcement_link: '',
  news_enabled: 'true',
  news_count: '3',

  meta_title_en: 'ZTF University Institute | Bertoua, Cameroon',
  meta_title_fr: 'Institut Universitaire ZTF | Bertoua, Cameroun',
  meta_description_en:
    'ZTF University Institute — Empowering World Innovators and Leaders for Global Impact. A Christian university in Bertoua, Cameroon.',
  meta_description_fr:
    "Institut Universitaire ZTF — Former les innovateurs et leaders mondiaux. Une université chrétienne à Bertoua, Cameroun.",
  og_image_url: '/images/campus1.png',
};

export const DEFAULT_STATS: HomeStat[] = [
  { label_en: 'Higher Institutes', label_fr: 'Instituts Supérieurs', value: '3' },
  { label_en: 'Students', label_fr: 'Étudiants', value: '300+' },
  { label_en: 'Faculty Members', label_fr: 'Enseignants', value: '100' },
  { label_en: 'Fields / Specialties', label_fr: 'Filières / Spécialités', value: '100+' },
  { label_en: 'Schools', label_fr: 'Écoles', value: '7' },
  { label_en: 'Programmes', label_fr: 'Programmes', value: '10+' },
];

export const DEFAULT_PARTNERS = [
  'CMF International',
  'WUPFC',
  'RTVC Cameroon',
  'University of Yaoundé I',
  'African Union Education',
  'CEMAC Region',
];

/** Social platforms supported by the CMS, in default display order. */
export const SOCIAL_PLATFORMS = [
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'twitter', label: 'X (Twitter)' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'website', label: 'Website' },
] as const;
