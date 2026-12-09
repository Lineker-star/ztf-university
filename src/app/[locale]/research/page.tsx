import { getL } from '@/lib/i18n/getL';
import type { Metadata } from 'next';
import { ExternalLink, FileText } from 'lucide-react';
import ResearchPageClient from './ResearchPageClient';
import CmsHero from '@/components/shared/CmsHero';
import { getPageData, getResearch } from '@/lib/cms';
import { DEFAULT_INNOVATIONS, DEFAULT_PROJECTS, DEFAULT_RESEARCH_AREAS } from '@/data/research';

const items = <T,>(v: unknown, d: T[]): T[] => {
  const list = (v as { items?: unknown } | undefined)?.items;
  return Array.isArray(list) && list.length ? (list as T[]) : d;
};

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? 'Recherche & Innovation | IU-ZTF' : 'Research & Innovation | ZTF University Institute', alternates: { canonical: `/${locale}/research` } };
}

const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : '');
const doiUrl = (d: string) => (!d ? '' : /^https?:/i.test(d) ? d : `https://doi.org/${d.replace(/^doi:\s*/i, '')}`);

export default async function ResearchPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const fr = locale === 'fr';
  const L = await getL(locale);
  const [research, page] = await Promise.all([getResearch(), getPageData('research')]);

  return (
    <>
      <CmsHero pageKey="research" locale={locale} fallbackImage="/images/2.jpg"
        fallbackTitle={L('Research & Innovation', 'Recherche & Innovation')}
        fallbackSubtitle={L('Advancing Knowledge in Central Africa', 'Faire avancer la connaissance en Afrique Centrale')} />
      <ResearchPageClient locale={locale}
        areas={items(page.areas, DEFAULT_RESEARCH_AREAS)}
        innovations={items(page.products, DEFAULT_INNOVATIONS)}
        projects={items(page.projects, DEFAULT_PROJECTS)} />
      {research.length > 0 && (
        <section className="py-16 bg-white" aria-labelledby="pubs-heading">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 id="pubs-heading" className="text-2xl md:text-3xl font-bold text-[#0A1628] font-heading mb-8">{L('Recent Publications', 'Publications récentes')}</h2>
            <ol className="space-y-4">
              {research.map(r => {
                const link = safeUrl(r.pdf_url) || doiUrl(r.doi);
                return (
                  <li key={r.id} className="border border-gray-100 rounded-2xl p-5 hover:shadow-md transition bg-gray-50">
                    <div className="flex items-start gap-3">
                      <FileText className="w-5 h-5 text-[#A8893E] flex-shrink-0 mt-1" aria-hidden="true" />
                      <div className="min-w-0">
                        <h3 className="font-bold text-[#0A1628]">{fr ? r.title_fr : r.title_en}</h3>
                        <p className="text-sm text-gray-600 mt-1">
                          {[r.authors, r.journal, r.date && new Date(r.date).getFullYear()].filter(Boolean).join(' · ')}
                        </p>
                        {(fr ? r.abstract_fr : r.abstract_en) && <p className="text-sm text-gray-700 mt-2 line-clamp-3">{fr ? r.abstract_fr : r.abstract_en}</p>}
                        {link && (
                          <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-[#A8893E] mt-2 hover:underline">
                            {r.pdf_url ? 'PDF' : 'DOI'} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}
    </>
  );
}
