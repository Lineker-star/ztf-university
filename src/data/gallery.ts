/** Fallback gallery shown until images are added in Admin → Gallery. */
export interface GalleryItem { src: string; category: string; title_en: string; title_fr: string; desc_en: string; desc_fr: string }

export const DEFAULT_GALLERY: GalleryItem[] = [
  {
    src: '/images/1.jpg',
    category: 'graduation',
    title_en: 'Graduation Awards Ceremony 2024',
    title_fr: 'Cérémonie de Remise de Prix 2024',
    desc_en: 'Award recipients at the annual ZTF University Institute graduation ceremony',
    desc_fr: "Lauréats lors de la cérémonie annuelle de remise de prix de l'IU-ZTF",
  },
  {
    src: '/images/2.jpg',
    category: 'graduation',
    title_en: 'Graduating Class — Hall Ceremony',
    title_fr: 'Promotion — Cérémonie en Salle',
    desc_en: 'Graduates in the official ZTF navy blue and gold gowns during the hall ceremony',
    desc_fr: "Diplômés en toges bleu marine et or de l'IU-ZTF lors de la cérémonie officielle",
  },
  {
    src: '/images/3.jpg',
    category: 'graduation',
    title_en: 'Outdoor Graduation Celebration',
    title_fr: 'Célébration Extérieure de Remise de Diplômes',
    desc_en: 'Students celebrate their graduation outdoors with blue and gold balloons',
    desc_fr: "Les étudiants célèbrent leur remise de diplômes en extérieur avec des ballons bleu et or",
  },
  {
    src: '/images/4.jpg',
    category: 'students',
    title_en: 'IU-ZTF at National Day Parade — Bertoua',
    title_fr: "L'IU-ZTF au Défilé de la Fête Nationale — Bertoua",
    desc_en: 'IU-ZTF students proudly representing their university at the Cameroonian National Day parade in Bertoua',
    desc_fr: "Les étudiants de l'IU-ZTF représentant fièrement leur université au défilé de la fête nationale à Bertoua",
  },
  {
    src: '/images/5.jpg',
    category: 'students',
    title_en: 'IU-ZTF Students with the Cameroonian Flag',
    title_fr: 'Étudiants IU-ZTF avec le Drapeau du Cameroun',
    desc_en: 'IU-ZTF students in their university blue polo shirts, proudly holding the Cameroonian flag',
    desc_fr: "Étudiants de l'IU-ZTF en polos bleus universitaires, tenant fièrement le drapeau du Cameroun",
  },
  {
    src: '/images/6.jpg',
    category: 'students',
    title_en: 'University Student March — Bertoua',
    title_fr: 'Marche des Étudiants — Bertoua',
    desc_en: 'ZTF University Institute students marching through the streets of Bertoua during a national celebration',
    desc_fr: "Les étudiants de l'Institut Universitaire ZTF défilant dans les rues de Bertoua lors d'une célébration nationale",
  },
];
