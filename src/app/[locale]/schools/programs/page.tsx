import type { Metadata } from 'next';
import { getAcademicStructure } from '@/lib/cms';
import { instituteCode, schoolName } from '@/lib/cms/academic';
import CmsHero from '@/components/shared/CmsHero';
import ProgramsPageClient, { type ProgramCard } from './ProgramsPageClient';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'fr' ? 'Programmes Académiques & Frais | IU-ZTF' : 'Academic Programmes & Fees | ZTF University Institute',
  };
}

export default async function SchoolsProgramsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ institute?: string; mode?: string; q?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const isFr = locale === 'fr';
  const academic = await getAcademicStructure();

  const programs: ProgramCard[] = academic.programs.map(p => {
    const inst = academic.institutes.find(i => i.id === p.institute_id);
    return {
      id: p.id,
      name_en: p.name_en,
      name_fr: p.name_fr,
      level: p.level,
      duration: p.duration_years,
      tuition: p.tuition_fee_xaf,
      online: p.is_online,
      instituteKey: inst?.code_en.toLowerCase() || '',
      instituteCode: instituteCode(academic, p, locale),
      kind: inst?.kind || 'higher_institute',
      school: schoolName(academic, p, locale),
      field: (() => { const f = academic.fields.find(x => x.id === p.field_id); return f ? (isFr ? f.name_fr : f.name_en) : ''; })(),
    };
  });

  const institutes = academic.institutes
    .filter(i => programs.some(p => p.instituteKey === i.code_en.toLowerCase()))
    .map(i => ({ key: i.code_en.toLowerCase(), label: `${isFr ? i.code_fr : i.code_en} — ${isFr ? i.name_fr : i.name_en}` }));

  return (
    <>
      <CmsHero
        pageKey="programs"
        locale={locale}
        fallbackTitle={isFr ? 'Programmes Académiques' : 'Academic Programmes'}
        fallbackSubtitle={isFr ? 'Excellence, foi et pertinence africaine' : 'Excellence, faith, and African relevance'}
        fallbackImage="/images/4.jpg"
      />
      <ProgramsPageClient
        locale={locale}
        programs={programs}
        institutes={institutes}
        initialInstitute={(sp.institute || 'all').toLowerCase()}
        initialMode={sp.mode === 'online' || sp.mode === 'campus' ? sp.mode : 'all'}
        initialQuery={sp.q || ''}
      />
    </>
  );
}
