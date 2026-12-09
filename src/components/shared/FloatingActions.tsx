'use client';
import { useL } from '@/lib/i18n/useL';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { ArrowUp, Share2, X } from 'lucide-react';
import SocialIcon, { SOCIAL_COLORS } from './SocialIcon';
import type { SocialLink } from '@/lib/cms/types';
import ChatWidget from './ChatWidget';

/** WhatsApp button, optional social speed-dial, back-to-top and the cookie notice. */
export default function FloatingActions({ whatsapp, social }: { whatsapp: string; social: SocialLink[] }) {
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();
  const [showTop, setShowTop] = useState(false);
  const [showCookie, setShowCookie] = useState(false);
  const [dialOpen, setDialOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    window.addEventListener('scroll', onScroll, { passive: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!localStorage.getItem('ztf-cookie-consent')) timer = setTimeout(() => setShowCookie(true), 2000);
    } catch { /* storage unavailable */ }
    return () => { window.removeEventListener('scroll', onScroll); if (timer) clearTimeout(timer); };
  }, []);

  const handleCookie = (accept: boolean) => {
    try { localStorage.setItem('ztf-cookie-consent', accept ? 'accepted' : 'declined'); } catch { /* ignore */ }
    setShowCookie(false);
  };

  return (
    <>
      <div className={`fixed end-4 lg:end-6 z-40 flex flex-col items-end gap-3 transition-all ${showCookie ? 'bottom-[calc(12rem+env(safe-area-inset-bottom))] lg:bottom-24' : 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6'}`}>
        {showTop && (
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="hidden lg:flex w-11 h-11 bg-[#0A1628] border border-[#C9A84C]/50 rounded-full shadow-lg items-center justify-center hover:bg-[#C9A84C] hover:text-[#0A1628] transition text-white"
            aria-label={L('Back to top', 'Retour en haut')}>
            <ArrowUp className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        {social.length > 0 && (
          <div className="hidden lg:flex flex-col items-end gap-2">
            {dialOpen && social.map(s => (
              <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.platform}
                style={{ backgroundColor: SOCIAL_COLORS[s.platform] || '#0A1628' }}
                className="w-11 h-11 rounded-full shadow-lg flex items-center justify-center text-white hover:scale-105 transition">
                <SocialIcon platform={s.platform} className="w-5 h-5" />
              </a>
            ))}
            <button type="button" onClick={() => setDialOpen(o => !o)} aria-expanded={dialOpen}
              aria-label={L('Our social media', 'Nos réseaux sociaux')}
              className="w-11 h-11 rounded-full shadow-lg flex items-center justify-center bg-[#C9A84C] text-[#0A1628] hover:bg-[#E8C96A] transition">
              {dialOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Share2 className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        )}

        <ChatWidget />

        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={L('Chat with us on WhatsApp', 'Discuter sur WhatsApp')}
            className="w-12 h-12 lg:w-14 lg:h-14 bg-[#25D366] rounded-full shadow-lg flex items-center justify-center hover:bg-[#1ebe5a] transition text-white motion-safe:animate-[pulse_2.5s_ease-in-out_infinite]">
            <SocialIcon platform="whatsapp" className="w-7 h-7" />
          </a>
        )}
      </div>

      {showCookie && (
        <div role="region" aria-label={L('Cookie notice', 'Avis sur les cookies')}
          className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 inset-x-0 z-50 bg-[#0A1628] border-t border-[#C9A84C]/30 p-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-gray-300 text-sm text-center sm:text-start">
              {L('We use essential cookies to improve your experience. ', 'Nous utilisons des cookies essentiels pour améliorer votre expérience. ')}{' '}
              <Link href={`/${locale}/privacy`} className="text-[#C9A84C] underline">{L('Privacy policy', 'Politique de confidentialité')}</Link>
            </p>
            <div className="flex gap-3 flex-shrink-0">
              <button type="button" onClick={() => handleCookie(true)}
                className="px-5 py-2 bg-[#C9A84C] text-[#0A1628] font-bold rounded-lg text-sm hover:bg-[#E8C96A] transition">
                {L('Accept', 'Accepter')}
              </button>
              <button type="button" onClick={() => handleCookie(false)}
                className="px-5 py-2 bg-white/10 text-white rounded-lg text-sm hover:bg-white/20 transition">
                {L('Decline', 'Refuser')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
