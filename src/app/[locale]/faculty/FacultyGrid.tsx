'use client';
import { useL } from '@/lib/i18n/useL';
import { useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import Modal from '@/components/ui/Modal';
import { BookOpen, Mail, GraduationCap, Lightbulb } from 'lucide-react';
import type { FacultyMember } from '@/lib/cms/types';
import { isOptimizable } from '@/lib/utils';

const initials = (name: string) =>
  name.replace(/^(Prof\.|Dr\.|Mr\.|Mrs\.|Rev\.|Pastor)\s+/i, '').split(' ').map(n => n[0]).join('').slice(0, 2);

export default function FacultyGrid({ faculty, locale }: { faculty: FacultyMember[]; locale: string }) {
  const t = useTranslations('faculty');
  const fr = locale === 'fr';
  const L = useL();
  const [selected, setSelected] = useState<FacultyMember | null>(null);
  const bio = (m: FacultyMember) => (fr ? m.bio_fr : m.bio_en) || m.bio_en;

  return (
    <>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mt-8">
        {faculty.map(member => (
          <li key={member.id}>
            <button type="button" onClick={() => setSelected(member)}
              className="w-full text-left bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all group">
              <div className="relative h-52 bg-gradient-to-b from-[#0A1628] to-[#162845] flex items-center justify-center">
                {member.photo_url
                  ? <Image src={member.photo_url} alt="" fill sizes="(max-width: 640px) 100vw, 300px" className="object-cover object-top" unoptimized={!isOptimizable(member.photo_url)} />
                  : <span className="w-20 h-20 bg-[#C9A84C]/20 rounded-full flex items-center justify-center text-3xl font-bold text-[#C9A84C] font-heading">{initials(member.full_name)}</span>}
              </div>
              <div className="p-5">
                <h3 className="font-bold text-[#0A1628] font-heading text-base mb-0.5">{member.full_name}</h3>
                {member.role && <p className="text-[#A8893E] text-xs font-semibold mb-1">{member.role}</p>}
                {member.department && <p className="text-gray-600 text-xs mb-3">{member.department}</p>}
                {member.publications_count > 0 && (
                  <p className="flex items-center gap-2 text-xs text-gray-500"><BookOpen className="w-3 h-3" aria-hidden="true" />{member.publications_count} {t('publications')}</p>
                )}
                <span className="mt-3 inline-block text-[#0A1628] text-xs font-semibold group-hover:text-[#A8893E] transition">{t('view_bio')} →</span>
              </div>
            </button>
          </li>
        ))}
      </ul>

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected?.full_name} size="lg">
        {selected && (
          <div>
            <div className="flex flex-col sm:flex-row items-start gap-6 mb-6">
              <div className="relative w-24 h-24 bg-gradient-to-b from-[#0A1628] to-[#162845] rounded-2xl flex items-center justify-center flex-shrink-0 overflow-hidden">
                {selected.photo_url
                  ? <Image src={selected.photo_url} alt="" fill sizes="96px" className="object-cover" unoptimized={!isOptimizable(selected.photo_url)} />
                  : <span className="text-2xl font-bold text-[#C9A84C] font-heading">{initials(selected.full_name)}</span>}
              </div>
              <div>
                <p className="text-[#A8893E] font-semibold">{selected.role}</p>
                <p className="text-gray-600 text-sm">{selected.department}</p>
                {selected.email && (
                  <a href={`mailto:${selected.email}`} className="flex items-center gap-1 text-sm text-gray-600 hover:text-[#A8893E] transition mt-1">
                    <Mail className="w-4 h-4" aria-hidden="true" /> {selected.email}
                  </a>
                )}
              </div>
            </div>
            {bio(selected) && (
              <div className="mb-6">
                <h4 className="font-bold text-[#0A1628] mb-2">{L('Biography', 'Biographie')}</h4>
                <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-line">{bio(selected)}</p>
              </div>
            )}
            {selected.qualifications.length > 0 && (
              <div className="mb-4">
                <h4 className="font-bold text-[#0A1628] mb-2 flex items-center gap-2"><GraduationCap className="w-4 h-4 text-[#A8893E]" aria-hidden="true" /> {t('qualifications')}</h4>
                <ul className="list-disc pl-5 space-y-1">{selected.qualifications.map(q => <li key={q} className="text-sm text-gray-700">{q}</li>)}</ul>
              </div>
            )}
            {selected.specializations.length > 0 && (
              <div className="mb-4">
                <h4 className="font-bold text-[#0A1628] mb-2 flex items-center gap-2"><Lightbulb className="w-4 h-4 text-[#A8893E]" aria-hidden="true" /> {t('specializations')}</h4>
                <div className="flex flex-wrap gap-2">
                  {selected.specializations.map(s => <span key={s} className="bg-[#C9A84C]/10 text-[#7a6228] px-3 py-1 rounded-full text-xs font-semibold">{s}</span>)}
                </div>
              </div>
            )}
            {selected.publications_count > 0 && (
              <div className="bg-gray-50 rounded-xl p-4 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#A8893E]" aria-hidden="true" />
                <span className="font-bold text-[#0A1628]">{selected.publications_count}</span>
                <span className="text-gray-600 text-sm">{t('publications')}</span>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
