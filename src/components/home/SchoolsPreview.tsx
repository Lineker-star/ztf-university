import { useL } from '@/lib/i18n/useL';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import SectionTitle from '@/components/shared/SectionTitle';
import { ArrowRight, Building2, BookOpen, Layers } from 'lucide-react';
import type { InstituteTree } from '@/lib/cms/academic';
import { colorOf, KIND_LABEL } from '@/lib/cms/academic';

/** Institutes overview generated from Admin → Academics (structure & fees). */
export default function SchoolsPreview({ tree }: { tree: InstituteTree[] }) {
  const t = useTranslations('schools');
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();

  return (
    <section className="py-8 sm:py-20 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <SectionTitle title={t('title')} subtitle={t('subtitle')} center />
        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 -mx-4 px-4 pb-2 mt-6 sm:mt-10 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-6 sm:overflow-visible [&>*]:min-w-[82%] [&>*]:snap-start sm:[&>*]:min-w-0">
          {tree.map(inst => {
            const c = colorOf(inst.color);
            const fields = inst.schools.reduce((n, s) => n + s.fields.length, 0) + inst.fields.length;
            return (
              <Link key={inst.id} href={`/${locale}/schools#${inst.code_en.toLowerCase()}`}
                className={`bg-white rounded-2xl p-6 border-t-4 ${c.border} border-x border-b border-gray-100 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300 group flex flex-col`}>
                <div className="flex items-center justify-between mb-4">
                  <span className={`w-12 h-12 ${c.bg} ${c.text} rounded-xl flex items-center justify-center`}><Building2 className="w-6 h-6" aria-hidden="true" /></span>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${c.chip}`}>{L(KIND_LABEL[inst.kind].en, KIND_LABEL[inst.kind].fr)}</span>
                </div>
                <p className={`text-sm font-bold ${c.text}`}>{fr ? inst.code_fr : inst.code_en}</p>
                <h3 className="font-bold text-[#0A1628] mb-2 font-heading text-lg leading-snug">{fr ? inst.name_fr : inst.name_en}</h3>
                <p className="text-gray-600 text-sm mb-4 line-clamp-2 flex-1">{fr ? inst.description_fr : inst.description_en}</p>
                <div className="flex flex-wrap gap-3 text-xs text-gray-600 mb-4">
                  {inst.schools.length > 0 && <span className="flex items-center gap-1"><Layers className="w-3.5 h-3.5" aria-hidden="true" />{inst.schools.length} {L('schools', 'écoles')}</span>}
                  {fields > 0 && <span className="flex items-center gap-1"><Layers className="w-3.5 h-3.5" aria-hidden="true" />{fields} {L('fields', 'filières')}</span>}
                  {inst.programs.length > 0 && <span className="flex items-center gap-1"><BookOpen className="w-3.5 h-3.5" aria-hidden="true" />{inst.programs.length} programmes</span>}
                </div>
                <span className="inline-flex items-center gap-1 text-[#A8893E] font-semibold text-sm group-hover:gap-2 transition-all">
                  {t('view_programs')} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
        <div className="text-center mt-10 flex flex-col sm:flex-row gap-3 justify-center">
          <Link href={`/${locale}/schools`} className="inline-flex items-center justify-center gap-2 bg-[#0A1628] text-white font-bold px-8 py-4 rounded-xl hover:bg-[#162845] transition">
            {L('All schools & institutes', 'Toutes les écoles & instituts')} <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </Link>
          <Link href={`/${locale}/schools/programs`} className="inline-flex items-center justify-center gap-2 border-2 border-[#0A1628] text-[#0A1628] font-bold px-8 py-4 rounded-xl hover:bg-[#0A1628]/5 transition">
            {L('Programmes & fees', 'Programmes & frais')}
          </Link>
        </div>
      </div>
    </section>
  );
}
