import Image from 'next/image';
import { getHero } from '@/lib/cms';
import HeroBackground from './HeroBackground';
import { isOptimizable } from '@/lib/utils';

interface Props {
  pageKey: string;
  locale: string;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  fallbackImage?: string;
  badge?: React.ReactNode;
  children?: React.ReactNode;
  size?: 'md' | 'lg';
}

/**
 * Inner-page hero banner. Title, subtitle, image, overlay, focal point and
 * slideshow come from Admin → Hero Sections (cms_hero_sections), with the
 * page's own copy as fallback.
 */
export default async function CmsHero({
  pageKey, locale, fallbackTitle, fallbackSubtitle = '', fallbackImage = '/images/1.jpg', badge, children, size = 'md',
}: Props) {
  const hero = await getHero(pageKey);
  const fr = locale === 'fr';
  const title = (fr ? hero?.title_fr : hero?.title_en) || fallbackTitle;
  const subtitle = (fr ? hero?.subtitle_fr : hero?.subtitle_en) || fallbackSubtitle;
  const image = hero?.background_image || fallbackImage;
  const opacity = Math.min(Math.max(hero?.overlay_opacity ?? 0.65, 0), 0.95);
  const position = hero?.object_position || 'center';
  const slides = hero?.slideshow?.length ? hero.slideshow : null;

  return (
    <section className="relative pt-16 lg:pt-20 bg-[#0A1628]" aria-labelledby={`hero-${pageKey}`}>
      <div className={`relative overflow-hidden ${size === 'lg' ? 'min-h-[22rem] md:min-h-[28rem]' : 'min-h-[16rem] md:min-h-[20rem]'} flex items-center`}>
        {slides ? (
          <HeroBackground images={slides} intervalMs={hero?.interval_ms ?? 6000} position={position} alt={title} />
        ) : (
          <Image src={image} alt="" fill priority sizes="100vw" unoptimized={!isOptimizable(image)} className="object-cover" style={{ objectPosition: position }} />
        )}
        <div className="absolute inset-0 bg-[#0A1628]" style={{ opacity }} aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1628]/80 via-transparent to-transparent" aria-hidden="true" />
        <div className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 py-12 text-center">
          {badge}
          <h1 id={`hero-${pageKey}`} className="text-3xl sm:text-4xl md:text-5xl font-bold text-white font-heading mb-3 text-balance drop-shadow-lg">
            {title}
          </h1>
          {subtitle && (
            <p className="text-gray-200 text-base md:text-lg max-w-3xl mx-auto text-pretty">{subtitle}</p>
          )}
          {children}
        </div>
      </div>
      <div className="h-1 bg-gradient-to-r from-transparent via-[#C9A84C] to-transparent" aria-hidden="true" />
    </section>
  );
}
