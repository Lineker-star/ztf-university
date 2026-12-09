'use client';
import { useL } from '@/lib/i18n/useL';
import { useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { Ad } from '@/lib/cms/types';
import { localizeHref, themeOf, trackAd } from './track';
import { isOptimizable } from '@/lib/utils';

/**
 * Inline promotional banner(s) for a placement (home sections, page tops, footer).
 * Image-only ads render as a full clickable banner; others as a styled card.
 */
export default function AdBanner({ ads, locale, className = '' }: { ads: Ad[]; locale: string; className?: string }) {
  const fr = locale === 'fr';
  const L = useL();
  useEffect(() => { ads.forEach(a => trackAd(a.id, 'impression')); }, [ads]);
  if (!ads.length) return null;

  return (
    <section aria-label={L('Promotions', 'Annonces')} className={`py-8 sm:py-10 ${className}`}>
      <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-5 ${ads.length > 1 ? 'md:grid-cols-2' : ''}`}>
        {ads.map(ad => {
          const theme = themeOf(ad.theme);
          const title = fr ? ad.title_fr : ad.title_en;
          const body = fr ? ad.body_fr : ad.body_en;
          const cta = (fr ? ad.cta_label_fr : ad.cta_label_en) || (L('Learn more', 'En savoir plus'));
          const href = localizeHref(ad.link_url, locale);
          const linkProps = {
            href, onClick: () => trackAd(ad.id, 'click'),
            target: ad.open_in_new_tab ? '_blank' : undefined,
            rel: ad.open_in_new_tab ? 'noopener noreferrer sponsored' : undefined,
          };

          if (ad.image_url && !title && !body) {
            const img = (
              <div className="relative w-full aspect-[4/1] min-h-[110px] rounded-2xl overflow-hidden shadow-md">
                <Image src={ad.image_url} alt={ad.cta_label_en || 'Promotion'} fill sizes="(max-width: 768px) 100vw, 1200px"
                  className="object-cover" unoptimized={!isOptimizable(ad.image_url)} />
              </div>
            );
            return href ? <Link key={ad.id} {...linkProps} className="block hover:opacity-95 transition">{img}</Link> : <div key={ad.id}>{img}</div>;
          }

          return (
            <div key={ad.id} className={`rounded-2xl overflow-hidden shadow-lg ${theme.card} flex flex-col sm:flex-row`}>
              {ad.image_url && (
                <div className="relative sm:w-2/5 aspect-[16/9] sm:aspect-auto min-h-[160px]">
                  <Image src={ad.image_url} alt="" fill sizes="(max-width: 640px) 100vw, 480px" className="object-cover"
                    unoptimized={!isOptimizable(ad.image_url)} />
                </div>
              )}
              <div className="flex-1 p-6 sm:p-8 flex flex-col justify-center">
                {title && <h2 className="text-xl sm:text-2xl font-bold font-heading mb-2">{title}</h2>}
                {body && <p className={`text-sm sm:text-base mb-4 whitespace-pre-line ${theme.text}`}>{body}</p>}
                {href && (
                  <Link {...linkProps} className={`self-start inline-flex items-center font-bold px-6 py-3 rounded-xl transition ${theme.button}`}>
                    {cta}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
