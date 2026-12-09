'use client';
import { useL } from '@/lib/i18n/useL';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslations, useLocale } from 'next-intl';
import { motion, useReducedMotion } from 'framer-motion';
import { GraduationCap, ArrowRight, BookOpen, Briefcase } from 'lucide-react';
import HeroSlideshow, { type Slide } from '@/components/home/HeroSlideshow';

export interface HomeHeroProps {
  title?: string; subtitle?: string; slides?: Slide[]; overlay?: number; intervalMs?: number;
  academicYear: string; admissionsOpen: boolean; siteShort: string;
}

export default function HeroSection({ title, subtitle, slides, overlay, intervalMs, academicYear, admissionsOpen, siteShort }: HomeHeroProps) {
  const t = useTranslations('hero');
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();
  const reduce = useReducedMotion();
  const fade = (delay: number, y = 20) => reduce ? {} : { initial: { opacity: 0, y }, animate: { opacity: 1, y: 0 }, transition: { delay } };

  return (
    <HeroSlideshow slides={slides} overlayOpacity={overlay ?? 0.72} intervalMs={intervalMs} label={L('Slide', 'Diapositive')}>
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#C9A84C] to-transparent z-10" />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-32 pb-12 sm:pb-20 text-center">
        <motion.div {...fade(0.2, -20)}
          className="inline-flex items-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold text-xs sm:text-sm px-4 sm:px-5 py-2 rounded-full mb-4 sm:mb-6">
          <GraduationCap className="w-4 h-4" aria-hidden="true" />
          {admissionsOpen
            ? (L('Admissions for {academicYear} are now open', 'Admissions {academicYear} ouvertes').replace('{academicYear}', String(academicYear)))
            : (L('Academic year {academicYear}', 'Année académique {academicYear}').replace('{academicYear}', String(academicYear)))}
        </motion.div>

        <motion.h1 {...fade(0.3, 30)} className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-white font-heading mb-2 leading-tight text-balance">
          {title || (fr
            ? <>INSTITUT UNIVERSITAIRE <span className="text-[#C9A84C]">ZTF</span></>
            : <>ZTF UNIVERSITY <span className="text-[#C9A84C]">INSTITUTE</span></>)}
        </motion.h1>
        <motion.p {...fade(0.35, 0)} className="text-[#C9A84C] font-semibold text-sm sm:text-base mb-4">{siteShort}</motion.p>

        <motion.p {...fade(0.4)} className="text-base md:text-xl text-gray-100 mb-3 max-w-3xl mx-auto font-heading italic">
          &ldquo;{t('tagline')}&rdquo;
        </motion.p>
        <motion.p {...fade(0.5, 0)} className="hidden sm:block text-gray-200 mb-6 max-w-2xl mx-auto text-sm md:text-base">
          {subtitle || t('subtitle')}
        </motion.p>

        <motion.figure {...fade(0.55, 0)} className="hidden sm:flex mb-7 max-w-2xl mx-auto flex-col sm:flex-row items-center gap-4 p-4 border-l-4 border-[#C9A84C] bg-black/25 rounded-r-xl text-left">
          <Image src="/images/Founder.jpeg" alt={L('Prof. Zacharias Tanee Fomum, founder', 'Prof. Zacharias Tanee Fomum, fondateur')}
            width={72} height={72} className="rounded-full border-2 border-[#C9A84C] object-cover w-[72px] h-[72px] flex-shrink-0" />
          <div>
            <blockquote className="text-gray-100 italic text-sm leading-relaxed">&ldquo;{t('quote')}&rdquo;</blockquote>
            <figcaption className="text-[#C9A84C] text-xs mt-2 font-semibold">{t('quote_author')}</figcaption>
          </div>
        </motion.figure>

        <motion.div {...fade(0.7)} className="grid grid-cols-2 sm:flex sm:flex-row gap-3 sm:gap-4 justify-center">
          {admissionsOpen && (
            <Link href={`/${locale}/admission/apply`}
              className="inline-flex items-center justify-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold px-4 sm:px-8 py-3.5 sm:py-4 rounded-xl hover:bg-[#E8C96A] transition text-sm sm:text-base md:text-lg shadow-lg shadow-[#C9A84C]/20">
              <GraduationCap className="w-5 h-5" aria-hidden="true" /> {t('cta_apply')}
            </Link>
          )}
          <Link href={`/${locale}/schools`}
            className="inline-flex items-center justify-center gap-2 border-2 border-white/40 text-white font-bold px-4 sm:px-8 py-3.5 sm:py-4 rounded-xl hover:bg-white/10 transition text-sm sm:text-base md:text-lg">
            <BookOpen className="w-5 h-5" aria-hidden="true" /> {t('cta_explore')} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link href={`/${locale}/careers`}
            className={`${admissionsOpen ? 'col-span-2 sm:col-span-1' : ''} inline-flex items-center justify-center gap-2 bg-white/10 backdrop-blur border-2 border-[#C9A84C]/60 text-white font-bold px-4 sm:px-8 py-3.5 sm:py-4 rounded-xl hover:bg-[#C9A84C]/20 transition text-sm sm:text-base md:text-lg`}>
            <Briefcase className="w-5 h-5 text-[#C9A84C]" aria-hidden="true" /> {L('Job application', "Candidature d'emploi")}
          </Link>
        </motion.div>
      </div>
    </HeroSlideshow>
  );
}
