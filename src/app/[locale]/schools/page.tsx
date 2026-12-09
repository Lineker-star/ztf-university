import type { Metadata } from 'next';
import { getAcademicStructure, getSettings } from '@/lib/cms';
import { buildTree } from '@/lib/cms/academic';
import CmsHero from '@/components/shared/CmsHero';
import SchoolsClient from './SchoolsClient';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'fr' ? 'Écoles & Instituts | Institut Universitaire ZTF' : 'Schools & Institutes | ZTF University Institute',
    description: locale === 'fr'
      ? 'Instituts supérieurs, écoles, filières, spécialités et frais de scolarité de l’Institut Universitaire ZTF.'
      : 'Higher institutes, schools, fields of study, specialties and tuition fees at ZTF University Institute.',
  };
}

export default async function SchoolsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const isFr = locale === 'fr';
  const [academic, settings] = await Promise.all([getAcademicStructure(), getSettings()]);
  const tree = buildTree(academic);

  const higher = tree.filter(i => i.kind === 'higher_institute').length;
  const standalone = tree.filter(i => i.kind === 'standalone_school').length;
  const vocational = tree.filter(i => i.kind === 'vocational').length;
  const schoolCount = academic.schools.filter(s => tree.find(i => i.id === s.institute_id)?.kind === 'higher_institute').length;

  const subtitle = isFr
    ? `${higher} Instituts Supérieurs${standalone ? ` + ${standalone} École Spécialisée` : ''} · ${schoolCount} Écoles · ${vocational} Instituts de Formation Professionnelle`
    : `${higher} Higher Institutes${standalone ? ` + ${standalone} Specialist School` : ''} · ${schoolCount} Schools · ${vocational} Vocational Training Institutes`;

  return (
    <>
      <CmsHero
        pageKey="schools"
        locale={locale}
        fallbackTitle={isFr ? 'Nos Écoles & Instituts Supérieurs' : 'Our Schools & Higher Institutes'}
        fallbackSubtitle={subtitle}
        fallbackImage="/images/3.jpg"
      />
      <SchoolsClient
        locale={locale}
        tree={tree}
        levels={academic.levels}
        preregistrationFee={Number(settings.preregistration_fee || 0) || null}
        feesNote={isFr ? settings.fees_note_fr : settings.fees_note_en}
      />
    </>
  );
}
