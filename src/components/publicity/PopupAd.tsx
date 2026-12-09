'use client';
import { useL } from '@/lib/i18n/useL';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { X } from 'lucide-react';
import type { Ad } from '@/lib/cms/types';
import { localizeHref, themeOf, trackAd } from './track';
import { isOptimizable } from '@/lib/utils';

/**
 * Promotional popup (Admin → Publicity, placement "Popup").
 * Shown once per browser session, after a short delay, never on admission forms.
 * Accessible modal: focus moves in, Escape closes, focus returns.
 */
export default function PopupAd({ ads, locale }: { ads: Ad[]; locale: string }) {
  const fr = locale === 'fr';
  const L = useL();
  const ad = ads[0];
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!ad) return;
    if (window.location.pathname.includes('/admission/apply')) return;
    try { if (sessionStorage.getItem(`ztf-popup-${ad.id}`)) return; } catch { /* ignore */ }
    const timer = setTimeout(() => {
      lastFocus.current = document.activeElement as HTMLElement;
      setOpen(true);
      trackAd(ad.id, 'impression');
      try { sessionStorage.setItem(`ztf-popup-${ad.id}`, '1'); } catch { /* ignore */ }
    }, 4000);
    return () => clearTimeout(timer);
  }, [ad]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); lastFocus.current?.focus?.(); };
  }, [open]);

  if (!ad || !open) return null;
  const theme = themeOf(ad.theme);
  const title = fr ? ad.title_fr : ad.title_en;
  const body = fr ? ad.body_fr : ad.body_en;
  const cta = (fr ? ad.cta_label_fr : ad.cta_label_en) || (L('Learn more', 'En savoir plus'));
  const href = localizeHref(ad.link_url, locale);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="presentation">
      <button type="button" aria-label={L('Close', 'Fermer')} tabIndex={-1}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-default" onClick={() => setOpen(false)} />
      <div role="dialog" aria-modal="true" aria-labelledby="popup-ad-title"
        className={`relative w-full max-w-md rounded-3xl overflow-hidden shadow-2xl ${theme.card} animate-fade-in-up`}>
        <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label={L('Close', 'Fermer')}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
        {ad.image_url && (
          <div className="relative aspect-[16/10] bg-black/10">
            <Image src={ad.image_url} alt="" fill sizes="448px" className="object-cover" unoptimized={!isOptimizable(ad.image_url)} />
          </div>
        )}
        <div className="p-6 sm:p-7">
          <h2 id="popup-ad-title" className="text-2xl font-bold font-heading mb-2">{title}</h2>
          {body && <p className={`text-sm leading-relaxed mb-5 whitespace-pre-line ${theme.text}`}>{body}</p>}
          {href && (
            <Link href={href} onClick={() => { trackAd(ad.id, 'click'); setOpen(false); }}
              target={ad.open_in_new_tab ? '_blank' : undefined} rel={ad.open_in_new_tab ? 'noopener noreferrer' : undefined}
              className={`inline-flex w-full justify-center items-center font-bold px-6 py-3 rounded-xl transition ${theme.button}`}>
              {cta}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
