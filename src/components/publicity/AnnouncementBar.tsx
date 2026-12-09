'use client';
import { useL } from '@/lib/i18n/useL';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X, ArrowRight, Megaphone } from 'lucide-react';
import type { Ad } from '@/lib/cms/types';
import { localizeHref, themeOf, trackAd } from './track';

/** Top-of-site announcement bar (Admin → Publicity, placement "Announcement bar"). */
export default function AnnouncementBar({ ads, locale }: { ads: Ad[]; locale: string }) {
  const fr = locale === 'fr';
  const L = useL();
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(true);
  const ad = ads[index % Math.max(ads.length, 1)];
  const key = ads.map(a => a.id + a.title_en).join('|');

  useEffect(() => {
    try { setDismissed(sessionStorage.getItem('ztf-announce-dismissed') === key); } catch { setDismissed(false); }
  }, [key]);

  // Rotate between several announcements.
  useEffect(() => {
    if (ads.length < 2 || dismissed) return;
    const timer = setInterval(() => setIndex(i => (i + 1) % ads.length), 7000);
    return () => clearInterval(timer);
  }, [ads.length, dismissed]);

  // Publish height so page content is pushed below the fixed header.
  useEffect(() => {
    const root = document.documentElement;
    const update = () => root.style.setProperty('--announce-h', `${!dismissed && ref.current ? ref.current.offsetHeight : 0}px`);
    update();
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('resize', update); root.style.setProperty('--announce-h', '0px'); };
  }, [dismissed, index]);

  useEffect(() => { if (ad && !dismissed) trackAd(ad.id, 'impression'); }, [ad, dismissed]);

  if (!ad || dismissed) return null;
  const theme = themeOf(ad.theme);
  const title = fr ? ad.title_fr : ad.title_en;
  const cta = (fr ? ad.cta_label_fr : ad.cta_label_en) || (L('Learn more', 'En savoir plus'));
  const href = localizeHref(ad.link_url, locale);

  return (
    <div ref={ref} role="region" aria-label={L('Announcement', 'Annonce')} className={`${theme.bar} text-sm`}>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center gap-3">
        <Megaphone className="w-4 h-4 flex-shrink-0 hidden sm:block" aria-hidden="true" />
        <p className="flex-1 min-w-0 font-semibold text-center sm:text-left truncate sm:whitespace-normal" aria-live="polite">
          {title}
        </p>
        {href && (
          <Link href={href} onClick={() => trackAd(ad.id, 'click')}
            target={ad.open_in_new_tab ? '_blank' : undefined} rel={ad.open_in_new_tab ? 'noopener noreferrer' : undefined}
            className="inline-flex items-center gap-1 font-bold underline underline-offset-2 whitespace-nowrap">
            {cta} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        )}
        <button type="button" onClick={() => { setDismissed(true); try { sessionStorage.setItem('ztf-announce-dismissed', key); } catch { /* ignore */ } }}
          className="p-1 rounded hover:bg-black/10 flex-shrink-0" aria-label={L('Dismiss announcement', "Fermer l'annonce")}>
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
