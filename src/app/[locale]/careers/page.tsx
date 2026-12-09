import { getL } from '@/lib/i18n/getL';
import type { Metadata } from 'next';
import CmsHero from '@/components/shared/CmsHero';
import CareersForm from '@/components/careers/CareersForm';
import JobStatusCheck from '@/components/careers/JobStatusCheck';
import { getSettings, getAcademicStructure } from '@/lib/cms';
import {
  Briefcase, Clock, ExternalLink, FileCheck2, IdCard, FileText, GraduationCap, Mail, Search, Users, CheckCircle2, PenLine,
} from 'lucide-react';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const L = await getL(locale);
  return {
    title: `${L('Careers — Teach at ZTF University', "Carrières — Enseigner à l'Université ZTF")} | IU-ZTF`,
    description: L('Apply to join ZTF University Institute as a part-time or full-time lecturer.', "Postulez pour rejoindre l'Institut Universitaire ZTF comme enseignant vacataire ou permanent."),
    alternates: { canonical: `/${locale}/careers` },
  };
}

export default async function CareersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const fr = locale === 'fr';
  const L = await getL(locale);
  const [settings, academic] = await Promise.all([getSettings(), getAcademicStructure()]);
  const open = settings.jobs_open !== 'false';
  const externalUrl = /^https?:\/\//i.test(settings.jobs_external_url || '') ? settings.jobs_external_url : '';
  const externalLabel = settings.jobs_external_label || L('Open the specialised application portal', 'Ouvrir le portail de candidature spécialisé');
  const intro = (fr ? settings.jobs_intro_fr : settings.jobs_intro_en) || L(
    'ZTF University Institute is building a faculty of competent, committed and God-fearing teachers. We welcome applications from qualified professionals and academics who wish to teach in our institutes, either part-time or full-time.',
    "L'Institut Universitaire ZTF constitue un corps enseignant compétent, engagé et craignant Dieu. Nous accueillons les candidatures de professionnels et d'universitaires qualifiés qui souhaitent enseigner dans nos instituts, à temps partiel ou à temps plein.",
  );
  const institutes = academic.institutes.map(i => {
    const code = fr ? i.code_fr || i.code_en : i.code_en;
    return { value: i.code_en || i.name_en, label: `${code ? `${code} — ` : ''}${fr ? i.name_fr || i.name_en : i.name_en}` };
  });

  const positions = [
    {
      key: 'part_time', Icon: Clock,
      title: L('Part-time lecturer', 'Enseignant vacataire'),
      text: L('Teach one or more courses each semester alongside your professional activity. Ideal for practitioners and academics from other institutions.', "Assurez un ou plusieurs cours par semestre en parallèle de votre activité professionnelle. Idéal pour les praticiens et les enseignants d'autres institutions."),
      points: [L('Flexible teaching hours', 'Horaires d’enseignement flexibles'), L('Paid per teaching hour', 'Rémunération à l’heure de cours'), L('Bring industry experience to students', 'Partagez votre expérience professionnelle')],
    },
    {
      key: 'full_time', Icon: Briefcase,
      title: L('Full-time lecturer', 'Enseignant permanent'),
      text: L('Join the permanent teaching staff: teaching, supervision of students and projects, research and participation in the life of the institute.', "Rejoignez le corps enseignant permanent : enseignement, encadrement des étudiants et des projets, recherche et participation à la vie de l'institut."),
      points: [L('Permanent position', 'Poste permanent'), L('Teaching, supervision and research', 'Enseignement, encadrement et recherche'), L('Career growth within the university', 'Évolution de carrière au sein de l’université')],
    },
  ];

  const documents = [
    { Icon: IdCard, text: L('Scan of your national ID card or passport', "Scan de votre carte nationale d'identité ou passeport") },
    { Icon: FileText, text: L('Updated CV in PDF format', 'CV à jour au format PDF') },
    { Icon: GraduationCap, text: L('Scan of your highest academic certificate', 'Scan de votre diplôme le plus élevé') },
    { Icon: PenLine, text: L('Application letter addressed to the Rector of ZTF University (upload a scan or write it in the form)', "Lettre de candidature adressée au Recteur de l'Université ZTF (scan à téléverser ou à rédiger dans le formulaire)") },
  ];

  const steps = [
    { Icon: FileCheck2, title: L('Apply online', 'Postulez en ligne'), text: L('Fill in the form and upload your documents.', 'Remplissez le formulaire et téléversez vos documents.') },
    { Icon: Search, title: L('Review', 'Étude du dossier'), text: L('The Rectorate reviews your profile and documents.', 'Le Rectorat étudie votre profil et vos documents.') },
    { Icon: Users, title: L('Interview', 'Entretien'), text: L('Shortlisted candidates are invited for an interview or a teaching demonstration.', 'Les candidats présélectionnés sont invités à un entretien ou une leçon test.') },
    { Icon: CheckCircle2, title: L('Decision', 'Décision'), text: L('You receive the decision by email or phone.', 'Vous recevez la décision par e-mail ou téléphone.') },
  ];

  return (
    <>
      <CmsHero pageKey="careers" locale={locale} fallbackImage="/images/2.jpg"
        fallbackTitle={L('Careers: teach at ZTF University', "Carrières : enseigner à l'Université ZTF")}
        fallbackSubtitle={L('Join our faculty as a part-time or full-time lecturer', 'Rejoignez notre corps enseignant comme vacataire ou permanent')} />

      <section className="py-10 sm:py-14 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#C9A84C]">
              <span className={`w-2 h-2 rounded-full ${open ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`} />
              {open ? L('Applications open', 'Candidatures ouvertes') : L('Applications closed', 'Candidatures fermées')}
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#0A1628] font-heading">{L('Join our faculty', 'Rejoignez notre corps enseignant')}</h2>
            <p className="mt-3 text-gray-600 leading-relaxed whitespace-pre-line">{intro}</p>
          </div>

          <div className="mt-8 grid gap-4 sm:gap-6 md:grid-cols-2">
            {positions.map(p => (
              <article key={p.key} className="rounded-2xl border border-gray-200 bg-gradient-to-br from-white to-[#FAF6EA] p-5 sm:p-6 shadow-sm flex flex-col">
                <div className="flex items-center gap-3">
                  <span className="w-11 h-11 rounded-xl bg-[#0A1628] text-[#C9A84C] flex items-center justify-center flex-shrink-0"><p.Icon className="w-5 h-5" aria-hidden="true" /></span>
                  <h3 className="text-lg sm:text-xl font-bold text-[#0A1628] font-heading">{p.title}</h3>
                </div>
                <p className="mt-3 text-sm text-gray-600 leading-relaxed">{p.text}</p>
                <ul className="mt-3 space-y-1.5 text-sm text-gray-700 flex-1">
                  {p.points.map(pt => <li key={pt} className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-[#C9A84C] mt-0.5 flex-shrink-0" aria-hidden="true" />{pt}</li>)}
                </ul>
                {open && (
                  <a href={`?position=${p.key}#apply`} className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-[#0A1628] hover:bg-[#E8C97A] transition">
                    {L('Apply for this position', 'Postuler à ce poste')}
                  </a>
                )}
              </article>
            ))}
          </div>

          {externalUrl && (
            <div className="mt-6 rounded-2xl bg-[#0A1628] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
              <div>
                <h3 className="font-bold font-heading text-lg">{L('Specialised application portal', 'Portail de candidature spécialisé')}</h3>
                <p className="text-sm text-gray-300 mt-1">{L('Continue your application on our specialised portal to complete additional forms and answer the recruitment questions.', 'Poursuivez votre candidature sur notre portail spécialisé pour remplir les formulaires complémentaires et répondre aux questions de recrutement.')}</p>
              </div>
              <a href={externalUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-[#0A1628] hover:bg-[#E8C97A] transition whitespace-nowrap">
                {externalLabel} <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </section>

      <section className="py-10 sm:py-14 bg-[#F7F5EF]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0A1628] font-heading">{L('Documents to provide', 'Documents à fournir')}</h2>
            <ul className="mt-4 space-y-3">
              {documents.map(d => (
                <li key={d.text} className="flex gap-3 rounded-xl bg-white p-3.5 shadow-sm">
                  <d.Icon className="w-5 h-5 text-[#C9A84C] flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="text-sm text-gray-700">{d.text}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-gray-500">{L('Accepted formats: PDF, JPG, PNG or WEBP, 20 MB maximum per file. Large photos are reduced automatically.', 'Formats acceptés : PDF, JPG, PNG ou WEBP, 20 Mo maximum par fichier. Les photos volumineuses sont réduites automatiquement.')}</p>
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0A1628] font-heading">{L('How it works', 'Comment ça marche')}</h2>
            <ol className="mt-4 space-y-3">
              {steps.map((s, i) => (
                <li key={s.title} className="flex gap-3 rounded-xl bg-white p-3.5 shadow-sm">
                  <span className="w-8 h-8 rounded-full bg-[#0A1628] text-[#C9A84C] text-sm font-bold flex items-center justify-center flex-shrink-0">{i + 1}</span>
                  <span>
                    <span className="block font-semibold text-[#0A1628] text-sm">{s.title}</span>
                    <span className="block text-sm text-gray-600">{s.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="apply" className="py-10 sm:py-14 bg-white scroll-mt-20">
        <div className="max-w-4xl mx-auto px-3 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0A1628] font-heading text-center">{L('Application form', 'Formulaire de candidature')}</h2>
          <p className="mt-2 text-center text-sm text-gray-600">{L('Fields marked * are required.', 'Les champs marqués * sont obligatoires.')}</p>
          {open ? (
            <CareersForm institutes={institutes} externalUrl={externalUrl} externalLabel={externalLabel} />
          ) : (
            <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50 p-6 text-center text-gray-700">
              <Mail className="w-8 h-8 mx-auto text-[#C9A84C]" aria-hidden="true" />
              <p className="mt-2">{L('Online applications are currently closed. Please check back later or contact the university.', "Les candidatures en ligne sont actuellement fermées. Revenez plus tard ou contactez l'université.")}</p>
            </div>
          )}
          <div className="mt-10"><JobStatusCheck /></div>
        </div>
      </section>
    </>
  );
}
