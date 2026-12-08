import type { BlogPostSummary } from '@/lib/cms/types';

/** Fallback posts shown until the first post is published from the admin CMS. */
export const FALLBACK_POSTS: BlogPostSummary[] = [
  {
    "id": "fallback-1",
    "slug": "graduation-ceremony-2025",
    "title_en": "ZTF University Institute Celebrates Successful 2025 Graduation Ceremony",
    "title_fr": "L'Institut Universitaire ZTF Célèbre la Cérémonie de Remise de Diplômes 2025",
    "excerpt_en": "ZTF University Institute celebrated its annual graduation ceremony with over 100 graduates receiving their degrees and certificates in Bertoua, Cameroon. Special prizes were awarded to distinguished graduates.",
    "excerpt_fr": "L'Institut Universitaire ZTF a célébré sa cérémonie annuelle de remise de diplômes avec plus de 100 diplômés à Bertoua. Des prix spéciaux ont été remis aux diplômés distingués.",
    "content_en": "",
    "content_fr": "",
    "cover_image": "/images/1.jpg",
    "author_name": "ZTF University Communications",
    "category": "news",
    "published_at": "2025-07-15",
    "read_time_minutes": 3,
    "is_featured": true
  },
  {
    "id": "fallback-2",
    "slug": "admissions-open-2026-2027",
    "title_en": "Admissions Now Open for Academic Year 2026–2027",
    "title_fr": "Ouverture des Inscriptions pour l'Année Académique 2026–2027",
    "excerpt_en": "ZTF University Institute is pleased to announce that admissions for the 2026–2027 academic year are now officially open across all programmes in our 3 Higher Institutes, 7 Schools, and 2 Vocational Training Institutes.",
    "excerpt_fr": "L'Institut Universitaire ZTF a le plaisir d'annoncer l'ouverture officielle des inscriptions pour l'année académique 2026–2027 dans tous les programmes.",
    "content_en": "",
    "content_fr": "",
    "cover_image": "/images/4.jpg",
    "author_name": "Admissions Office",
    "category": "admissions",
    "published_at": "2026-03-01",
    "read_time_minutes": 2,
    "is_featured": false
  },
  {
    "id": "fallback-3",
    "slug": "national-day-parade-2025",
    "title_en": "IU-ZTF Students Represent the University at National Day Parade in Bertoua",
    "title_fr": "Les Étudiants de l'IU-ZTF Représentent l'Université au Défilé de la Fête Nationale",
    "excerpt_en": "IU-ZTF students proudly marched through the streets of Bertoua in their university blue polo shirts, holding the Cameroonian flag during the national day celebration, drawing widespread admiration.",
    "excerpt_fr": "Les étudiants de l'IU-ZTF ont fièrement défilé dans les rues de Bertoua en portant leurs polos bleus universitaires et le drapeau du Cameroun lors de la fête nationale.",
    "content_en": "",
    "content_fr": "",
    "cover_image": "/images/5.jpg",
    "author_name": "Student Affairs Office",
    "category": "student_life",
    "published_at": "2025-05-20",
    "read_time_minutes": 2,
    "is_featured": false
  },
  {
    "id": "fallback-4",
    "slug": "ztf-legacy-excellence",
    "title_en": "The Legacy of Prof. Zacharias Tanee Fomum: Building Excellence in African Education",
    "title_fr": "L'Héritage du Prof. Zacharias Tanee Fomum : Bâtir l'Excellence dans l'Éducation Africaine",
    "excerpt_en": "Professor Zacharias Tanee Fomum (1945–2009) was one of Africa's greatest academic minds. With over 160 publications, 100+ supervised theses, and a Doctor of Science from Durham University, his legacy lives on at ZTF University Institute.",
    "excerpt_fr": "Le Professeur Zacharias Tanee Fomum (1945–2009) était l'un des plus grands esprits académiques d'Afrique. Avec plus de 160 publications et 100+ thèses supervisées, son héritage continue d'inspirer l'IU-ZTF.",
    "content_en": "",
    "content_fr": "",
    "cover_image": "/images/Founder.jpeg",
    "author_name": "Editorial Team",
    "category": "faith",
    "published_at": "2025-01-14",
    "read_time_minutes": 5,
    "is_featured": false
  },
  {
    "id": "fallback-5",
    "slug": "wcs-research-partnership",
    "title_en": "ZTF University Partners with World Conquest Science for Research Development",
    "title_fr": "L'IU-ZTF s'associe à World Conquest Science pour le Développement de la Recherche",
    "excerpt_en": "ZTF University Institute has formalized its academic partnership with World Conquest Science (WCS). This collaboration advances research in tropical medicinal plants, drug development, and scientific education in Cameroon.",
    "excerpt_fr": "L'Institut Universitaire ZTF a formalisé son partenariat académique avec World Conquest Science (WCS). Cette collaboration fait avancer la recherche en plantes médicinales tropicales.",
    "content_en": "",
    "content_fr": "",
    "cover_image": "/images/2.jpg",
    "author_name": "Research Office",
    "category": "research",
    "published_at": "2025-09-10",
    "read_time_minutes": 3,
    "is_featured": false
  },
  {
    "id": "fallback-6",
    "slug": "new-school-health-professions",
    "title_en": "ZTF University Establishes School of Health Professions (SHP/EMS)",
    "title_fr": "L'IU-ZTF crée l'École des Métiers de la Santé (EMS)",
    "excerpt_en": "ZTF University Institute announces the establishment of the School of Health Professions (SHP/EMS), a specialized professional school dedicated to training highly skilled health professionals in hands-on, competency-based programmes.",
    "excerpt_fr": "L'Institut Universitaire ZTF annonce la création de l'École des Métiers de la Santé (EMS), une école professionnelle spécialisée dédiée à la formation de professionnels de santé.",
    "content_en": "",
    "content_fr": "",
    "cover_image": "/images/3.jpg",
    "author_name": "Office of the Rector",
    "category": "news",
    "published_at": "2026-01-20",
    "read_time_minutes": 2,
    "is_featured": false
  }
];

export const BLOG_CATEGORIES = [
  { key: 'news', en: 'University News', fr: 'Actualités' },
  { key: 'admissions', en: 'Admissions', fr: 'Admissions' },
  { key: 'student_life', en: 'Student Life', fr: 'Vie Étudiante' },
  { key: 'academic', en: 'Academic', fr: 'Académique' },
  { key: 'faith', en: 'Faith & Learning', fr: 'Foi & Apprentissage' },
  { key: 'research', en: 'Research', fr: 'Recherche' },
  { key: 'events', en: 'Events', fr: 'Événements' },
];

export const catLabel = (key: string, fr: boolean) => {
  const c = BLOG_CATEGORIES.find(c => c.key === key);
  return c ? (fr ? c.fr : c.en) : key.replace(/_/g, ' ');
};
