import Link from 'next/link';
import { getL } from '@/lib/i18n/getL';
import { Briefcase, ArrowRight, Clock } from 'lucide-react';

/** Home page call to action for lecturer recruitment (links to /{locale}/careers). */
export default async function CareersBanner({ locale, open }: { locale: string; open: boolean }) {
  const L = await getL(locale);
  return (
    <section aria-labelledby="careers-banner" className="py-10 sm:py-14 bg-[#F7F5EF]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="rounded-3xl bg-white border border-[#C9A84C]/30 shadow-sm p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6">
          <span className="w-14 h-14 rounded-2xl bg-[#0A1628] text-[#C9A84C] flex items-center justify-center flex-shrink-0">
            <Briefcase className="w-7 h-7" aria-hidden="true" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-[#A8893E]">{L('Careers', 'Carrières')}</p>
            <h2 id="careers-banner" className="mt-1 text-xl sm:text-2xl font-bold text-[#0A1628] font-heading">{L('Teach at ZTF University', "Enseignez à l'Université ZTF")}</h2>
            <p className="mt-2 text-sm sm:text-base text-gray-600">
              {L('We recruit part-time and full-time lecturers. Apply online with your CV, certificate and a letter to the Rector.', 'Nous recrutons des enseignants vacataires et permanents. Postulez en ligne avec votre CV, votre diplôme et une lettre au Recteur.')}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-gray-500">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />{open ? L('Applications open', 'Candidatures ouvertes') : L('Applications closed', 'Candidatures fermées')}
            </p>
          </div>
          <Link href={`/${locale}/careers`}
            className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-6 py-3.5 font-bold text-[#0A1628] hover:bg-[#E8C96A] transition whitespace-nowrap">
            {L('Job application', "Candidature d'emploi")} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
