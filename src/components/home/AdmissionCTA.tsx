import { useL } from '@/lib/i18n/useL';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { GraduationCap, ArrowRight, CheckCircle } from 'lucide-react';

export default function AdmissionCTA({ academicYear, admissionsOpen }: { academicYear: string; admissionsOpen: boolean }) {
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();
  const features = [
    L('Faith-integrated education', 'Éducation intégrant la foi'),
    L('Recognised qualifications', 'Diplômes reconnus'),
    L('Affordable tuition', 'Frais abordables'),
    L('English & French programmes', 'Programmes en anglais et en français'),
  ];

  return (
    <section className="py-10 sm:py-20 bg-[#C9A84C]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <GraduationCap className="w-14 h-14 text-[#0A1628] mx-auto mb-6" aria-hidden="true" />
        <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-[#0A1628] font-heading mb-4 text-balance">
          {admissionsOpen
            ? (L('Apply Today for {academicYear}', 'Postulez dès aujourd\'hui pour {academicYear}').replace('{academicYear}', String(academicYear)))
            : (L('Prepare Your Application', 'Préparez votre candidature'))}
        </h2>
        <p className="text-[#0A1628]/85 text-base sm:text-lg mb-8 max-w-2xl mx-auto">
          {L('Begin your academic journey at ZTF University Institute — where faith meets excellence in the heart of Central Africa.', "Commencez votre parcours académique à l'Institut Universitaire ZTF — là où la foi rencontre l'excellence au cœur de l'Afrique centrale.")}
        </p>
        <ul className="flex flex-wrap justify-center gap-3 mb-10">
          {features.map(f => (
            <li key={f} className="flex items-center gap-2 bg-[#0A1628]/10 text-[#0A1628] px-4 py-2 rounded-full text-sm font-semibold">
              <CheckCircle className="w-4 h-4" aria-hidden="true" /> {f}
            </li>
          ))}
        </ul>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {admissionsOpen && (
            <Link href={`/${locale}/admission/apply`}
              className="inline-flex items-center justify-center gap-2 bg-[#0A1628] text-white font-bold px-10 py-4 rounded-xl hover:bg-[#162845] transition text-lg shadow-lg">
              {L('Start Your Application', 'Commencer ma candidature')} <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </Link>
          )}
          <Link href={`/${locale}/admission`}
            className="inline-flex items-center justify-center gap-2 border-2 border-[#0A1628] text-[#0A1628] font-bold px-10 py-4 rounded-xl hover:bg-[#0A1628]/10 transition text-lg">
            {L('Learn About Admission', "En savoir plus sur l'admission")}
          </Link>
        </div>
      </div>
    </section>
  );
}
