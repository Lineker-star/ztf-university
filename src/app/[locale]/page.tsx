import { getL } from '@/lib/i18n/getL';
import HeroSection from '@/components/home/HeroSection';
import StatsSection from '@/components/home/StatsSection';
import SchoolsPreview from '@/components/home/SchoolsPreview';
import FounderSection from '@/components/home/FounderSection';
import WhyZTF from '@/components/home/WhyZTF';
import OnlineBanner from '@/components/home/OnlineBanner';
import PartnersSection from '@/components/home/PartnersSection';
import AdmissionCTA from '@/components/home/AdmissionCTA';
import LatestNews from '@/components/home/LatestNews';
import ContactStrip from '@/components/home/ContactStrip';
import AdBanner from '@/components/publicity/AdBanner';
import AppQuickActions from '@/components/home/AppQuickActions';
import CareersBanner from '@/components/home/CareersBanner';
import InstallAppButton from '@/components/app/InstallAppButton';
import { setRequestLocale } from 'next-intl/server';
import {
  adsFor, getAcademicStructure, getAds, getAnnouncements, getBlogPosts, getHero, getHomeStats,
  getPartners, getPhones, getSettings, t, whatsappHref,
} from '@/lib/cms';
import { buildTree } from '@/lib/cms/academic';
import { Info, AlertTriangle, CheckCircle2, AlertOctagon } from 'lucide-react';

export const revalidate = 60;
// Only the configured locales exist; anything else (e.g. /missing-file.txt) is a 404, not a render error.
export const dynamicParams = false;

const ANN_STYLE = {
  info: { cls: 'bg-blue-50 border-blue-200 text-blue-900', Icon: Info },
  warning: { cls: 'bg-amber-50 border-amber-200 text-amber-900', Icon: AlertTriangle },
  success: { cls: 'bg-green-50 border-green-200 text-green-900', Icon: CheckCircle2 },
  urgent: { cls: 'bg-red-50 border-red-200 text-red-900', Icon: AlertOctagon },
};

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === 'fr';
  const L = await getL(locale);
  const [settings, hero, academic, posts, partners, ads, announcements] = await Promise.all([
    getSettings(), getHero('home'), getAcademicStructure(), getBlogPosts(), getPartners(), getAds(), getAnnouncements(),
  ]);
  const admissionsOpen = settings.admissions_open !== 'false';
  const slides = hero
    ? [hero.background_image, ...hero.slideshow].filter(Boolean).map(src => ({ src, position: hero.object_position }))
    : [];
  const contact = {
    phones: getPhones(settings),
    emails: [settings.email_main, settings.email_secondary].filter(Boolean),
    address: t(settings, 'address', locale), hours: t(settings, 'office_hours', locale), whatsapp: whatsappHref(settings),
  };

  return (
    <>
      <HeroSection
        title={hero ? (fr ? hero.title_fr : hero.title_en) || undefined : undefined}
        subtitle={hero ? (fr ? hero.subtitle_fr : hero.subtitle_en) || undefined : undefined}
        slides={slides.length ? slides : undefined}
        overlay={hero?.overlay_opacity}
        intervalMs={hero?.interval_ms}
        academicYear={settings.academic_year}
        admissionsOpen={admissionsOpen}
        siteShort={t(settings, 'site_short', locale)}
      />
      <AppQuickActions admissionsOpen={admissionsOpen} />
      <InstallAppButton variant="banner" className="pt-6 lg:pt-10" />
      {announcements.length > 0 && (
        <section aria-label={L('Announcements', 'Annonces')} className="bg-white pt-8">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-3">
            {announcements.slice(0, 3).map(a => {
              const { cls, Icon } = ANN_STYLE[a.type] || ANN_STYLE.info;
              const body = fr ? a.content_fr : a.content_en;
              return (
                <div key={a.id} className={`flex gap-3 p-4 rounded-xl border ${cls}`}>
                  <Icon className="w-5 h-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">{fr ? a.title_fr : a.title_en}</p>
                    {body && <p className="text-sm mt-1 whitespace-pre-line">{body}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      <StatsSection stats={getHomeStats(settings)} />
      <AdBanner ads={adsFor(ads, 'home_after_hero')} locale={locale} />
      <SchoolsPreview tree={buildTree(academic)} />
      {/* Long storytelling sections stay on desktop; the app view keeps them on their own pages. */}
      <div className="hidden lg:block"><FounderSection /></div>
      <div className="hidden lg:block"><WhyZTF /></div>
      <AdBanner ads={adsFor(ads, 'home_middle')} locale={locale} className="bg-gray-50" />
      {academic.programs.some(p => p.is_online) && <OnlineBanner />}
      <div className="hidden lg:block"><PartnersSection partners={partners} locale={locale} /></div>
      <AdmissionCTA academicYear={settings.academic_year} admissionsOpen={admissionsOpen} />
      <CareersBanner locale={locale} open={settings.jobs_open !== 'false'} />
      <LatestNews posts={posts} />
      <AdBanner ads={adsFor(ads, 'home_before_footer')} locale={locale} />
      <div className="hidden lg:block"><ContactStrip contact={contact} locale={locale} /></div>
    </>
  );
}
