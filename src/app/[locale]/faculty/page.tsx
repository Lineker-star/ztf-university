import { getL } from '@/lib/i18n/getL';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import FacultyGrid from './FacultyGrid';
import CmsHero from '@/components/shared/CmsHero';
import { Award, BookOpen, DollarSign, FileText, Monitor, Users, ArrowRight } from 'lucide-react';
import { getFaculty } from '@/lib/cms';
import type { FacultyMember } from '@/lib/cms/types';
import { isOptimizable } from '@/lib/utils';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? 'Corps enseignant & personnel | IU-ZTF' : 'Faculty & Staff | ZTF University Institute', alternates: { canonical: `/${locale}/faculty` } };
}

/** Shown only until the rectorate is entered in Admin → Faculty & Staff. */
const FALLBACK_LEADERS: FacultyMember[] = [
  { id: 'l1', full_name: 'Pastor Theodore ANDOSEH', title: 'Pastor', role: 'President', department: 'President, ZTF Foundation', bio_en: "Visionary founder of ZTF-UI, Pastor Andoseh carries forward Prof. ZTF's legacy into higher education across Africa.", bio_fr: "Fondateur visionnaire de l'IU-ZTF, le Pasteur Andoseh perpétue l'héritage du Prof. ZTF dans l'enseignement supérieur en Afrique.", photo_url: '/images/President & Promoter.png', email: '', specializations: [], qualifications: [], publications_count: 0, is_featured: true },
  { id: 'l2', full_name: 'Prof. Dieudonnée NJAMEN', title: 'Prof.', role: 'Rector', department: 'Chemistry, University of Yaoundé I', bio_en: '', bio_fr: '', photo_url: '/images/Rector.png', email: '', specializations: [], qualifications: [], publications_count: 0, is_featured: true },
  { id: 'l3', full_name: 'Prof. Moïse ADAMOU', title: 'Prof.', role: 'Vice-Rector', department: 'Applied Sciences', bio_en: '', bio_fr: '', photo_url: '/images/Vice Rector.jpg', email: '', specializations: [], qualifications: [], publications_count: 0, is_featured: true },
];

const ROLE_LABEL: Record<string, { en: string; fr: string }> = {
  President: { en: 'President & Promoter', fr: 'Président & Promoteur' },
  Rector: { en: 'Rector / Vice-Chancellor', fr: 'Recteur' },
  'Vice-Rector': { en: 'Vice-Rector / DVC', fr: 'Vice-Recteur' },
};

const ADMIN_DEPTS = [
  { en: 'Registry & Student Affairs', fr: 'Scolarité & Affaires Étudiantes', icon: FileText },
  { en: 'Finance & Accounting', fr: 'Finance & Comptabilité', icon: DollarSign },
  { en: 'Library & Documentation', fr: 'Bibliothèque & Documentation', icon: BookOpen },
  { en: 'IT & Technical Support', fr: 'Informatique & Support Technique', icon: Monitor },
  { en: 'Communications & PR', fr: 'Communication & Relations Publiques', icon: Users },
];

const Initials = ({ name }: { name: string }) => (
  <span className="text-2xl font-bold text-[#C9A84C] font-heading">
    {name.replace(/^(Prof\.|Dr\.|Mr\.|Mrs\.|Rev\.|Pastor)\s+/i, '').split(' ').map(n => n[0]).join('').slice(0, 2)}
  </span>
);

export default async function FacultyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const fr = locale === 'fr';
  const L = await getL(locale);
  const all = await getFaculty();

  const rectorate = all.filter(f => ['President', 'Rector', 'Vice-Rector'].includes(f.role));
  const leaders = rectorate.length ? rectorate : FALLBACK_LEADERS;
  const president = leaders.find(l => l.role === 'President');
  const others = leaders.filter(l => l !== president);
  const groups = [
    { key: 'directors', en: 'Directors of Institutes', fr: 'Directeurs des Instituts', list: all.filter(f => f.role === 'Director') },
    { key: 'hod', en: 'Heads of Department', fr: 'Chefs de Département', list: all.filter(f => f.role === 'HOD') },
    { key: 'lecturers', en: 'Our Faculty', fr: 'Notre corps enseignant', list: all.filter(f => f.role === 'Lecturer' || !f.role) },
    { key: 'staff', en: 'Administrative & Support Staff', fr: 'Personnel administratif & de soutien', list: all.filter(f => ['Admin Staff', 'Support Staff'].includes(f.role)) },
  ];
  const bio = (m: FacultyMember) => (fr ? m.bio_fr : m.bio_en) || m.bio_en;
  const roleLabel = (r: string) => ROLE_LABEL[r] ? (L(ROLE_LABEL[r].en, ROLE_LABEL[r].fr)) : r;

  return (
    <>
      <CmsHero pageKey="faculty" locale={locale} fallbackImage="/images/2.jpg"
        fallbackTitle={L('Faculty & Staff', 'Corps enseignant & personnel')}
        fallbackSubtitle={L('Meet the dedicated team shaping the next generation of African leaders', "Rencontrez l'équipe dédiée qui façonne la prochaine génération de leaders africains")} />

      <section className="py-16 bg-[#0A1628]" aria-labelledby="leadership-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 id="leadership-heading" className="text-3xl font-bold text-white font-heading mb-10 text-center">{L('University Leadership', "Direction de l'Université")}</h2>
          {president && (
            <div className="mb-8 bg-gradient-to-r from-[#0D1F3C] to-[#162845] border-2 border-[#C9A84C] rounded-3xl p-6 sm:p-8 max-w-3xl mx-auto shadow-xl">
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-[#C9A84C] flex-shrink-0 bg-[#162845] flex items-center justify-center">
                  {president.photo_url
                    ? <Image src={president.photo_url} alt={president.full_name} width={128} height={128} className="object-cover w-full h-full" unoptimized={!isOptimizable(president.photo_url)} />
                    : <Initials name={president.full_name} />}
                </div>
                <div className="text-center sm:text-left">
                  <span className="inline-block bg-[#C9A84C] text-[#0A1628] text-xs font-bold px-4 py-1 rounded-full mb-2 uppercase">{roleLabel(president.role)}</span>
                  <h3 className="text-2xl font-bold text-white font-heading">{president.full_name}</h3>
                  {president.department && <p className="text-[#C9A84C] font-semibold text-sm mb-3">{president.department}</p>}
                  {bio(president) && <p className="text-gray-300 text-sm leading-relaxed">{bio(president)}</p>}
                </div>
              </div>
            </div>
          )}
          <div className={`grid gap-6 max-w-3xl mx-auto ${others.length > 1 ? 'sm:grid-cols-2' : ''}`}>
            {others.map(m => (
              <div key={m.id} className="bg-white/5 border border-white/20 rounded-2xl p-6 text-center">
                <div className="w-24 h-24 rounded-full overflow-hidden mx-auto mb-4 border-2 border-[#C9A84C] bg-[#162845] flex items-center justify-center">
                  {m.photo_url
                    ? <Image src={m.photo_url} alt={m.full_name} width={96} height={96} className="object-cover w-full h-full" unoptimized={!isOptimizable(m.photo_url)} />
                    : <Initials name={m.full_name} />}
                </div>
                <span className="inline-block bg-[#C9A84C] text-[#0A1628] text-xs font-bold px-3 py-1 rounded-full mb-2">{roleLabel(m.role)}</span>
                <h3 className="font-bold text-white font-heading text-lg">{m.full_name}</h3>
                {m.department && <p className="text-gray-300 text-xs mt-1">{m.department}</p>}
                {bio(m) && <p className="text-gray-400 text-xs mt-2">{bio(m)}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {groups.filter(g => g.list.length > 0).map((g, i) => (
        <section key={g.key} className={`py-14 ${i % 2 ? 'bg-white' : 'bg-gray-50'}`} aria-labelledby={`grp-${g.key}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 id={`grp-${g.key}`} className="text-2xl font-bold text-[#0A1628] font-heading">{L(g.en, g.fr)}</h2>
            <FacultyGrid faculty={g.list} locale={locale} />
          </div>
        </section>
      ))}

      {!groups.some(g => g.key === 'staff' && g.list.length) && (
        <section className="py-14 bg-white" aria-labelledby="depts-heading">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 id="depts-heading" className="text-2xl font-bold text-[#0A1628] font-heading mb-8">{L('Administrative Services', 'Services administratifs')}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {ADMIN_DEPTS.map(({ en, fr: frLabel, icon: Icon }) => (
                <div key={en} className="bg-gray-50 rounded-2xl p-5 border border-gray-100 text-center">
                  <span className="w-12 h-12 bg-[#C9A84C]/10 rounded-xl flex items-center justify-center mx-auto mb-3"><Icon className="w-6 h-6 text-[#A8893E]" aria-hidden="true" /></span>
                  <p className="font-bold text-[#0A1628] text-sm">{L(en, frLabel)}</p>
                  <Link href={`/${locale}/contact`} className="text-xs text-[#A8893E] mt-2 block hover:underline">{L('Contact →', 'Contacter →')}</Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="py-16 bg-[#C9A84C]">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <Award className="w-12 h-12 text-[#0A1628] mx-auto mb-4" aria-hidden="true" />
          <h2 className="text-3xl font-bold text-[#0A1628] font-heading mb-3">{L('Join Our Team', 'Rejoignez notre équipe')}</h2>
          <p className="text-[#0A1628]/85 mb-6 max-w-xl mx-auto">
            {L('We are always looking for passionate academics and professionals to join ZTF University Institute.', "Nous cherchons toujours des académiciens et professionnels passionnés pour rejoindre l'Institut Universitaire ZTF.")}
          </p>
          <Link href={`/${locale}/contact`} className="inline-flex items-center gap-2 bg-[#0A1628] text-white font-bold px-8 py-3 rounded-xl hover:bg-[#162845] transition">
            {L('Get in touch', 'Nous contacter')} <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
