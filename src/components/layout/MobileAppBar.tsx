'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Home, GraduationCap, Newspaper, LayoutGrid, BookOpen, Info, School, Users, FlaskConical, Images, PlaySquare,
  Mail, Phone, X, Download, ClipboardList, Share,
} from 'lucide-react';
import { LanguageGrid } from './LanguageSwitcher';
import SocialIcon from '@/components/shared/SocialIcon';
import type { SocialLink } from '@/lib/cms/types';
import type { NavInstitute } from './Navbar';

interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/**
 * App-style navigation for phones and tablets (< lg): a bottom tab bar and a
 * "Menu" bottom sheet. Desktop keeps the classic header and footer.
 */
export default function MobileAppBar({ institutes, social, admissionsOpen, contact }: {
  institutes: NavInstitute[]; social: SocialLink[]; admissionsOpen: boolean;
  contact: { phone?: string; email?: string; whatsapp?: string };
}) {
  const locale = useLocale();
  const nav = useTranslations('nav');
  const pathname = usePathname() || '';
  const base = `/${locale}`;
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setOpen(false); }
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as BeforeInstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const t = setTimeout(() => {
      setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
      setStandalone(window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    }, 0);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); clearTimeout(t); };
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
  }, [open]);

  const isActive = (href: string, exact = false) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const tabs = [
    { href: base, label: nav('home'), Icon: Home, active: isActive(base, true) },
    { href: `${base}/schools/programs`, label: nav('programs'), Icon: BookOpen, active: isActive(`${base}/schools`) },
    admissionsOpen
      ? { href: `${base}/admission/apply`, label: nav('apply'), Icon: GraduationCap, active: isActive(`${base}/admission`), primary: true }
      : { href: `${base}/admission`, label: nav('admission'), Icon: ClipboardList, active: isActive(`${base}/admission`), primary: true },
    { href: `${base}/blog`, label: nav('blog'), Icon: Newspaper, active: isActive(`${base}/blog`) },
  ];

  const tiles = [
    { href: `${base}/about`, label: nav('about_short'), Icon: Info },
    { href: `${base}/schools`, label: nav('schools_short'), Icon: School },
    { href: `${base}/admission`, label: nav('admission'), Icon: ClipboardList },
    { href: `${base}/faculty`, label: nav('faculty_short'), Icon: Users },
    { href: `${base}/research`, label: nav('research_short'), Icon: FlaskConical },
    { href: `${base}/gallery`, label: nav('gallery'), Icon: Images },
    { href: `${base}/media`, label: nav('media'), Icon: PlaySquare },
    { href: `${base}/contact`, label: nav('contact'), Icon: Mail },
  ];

  const install = async () => {
    if (!installEvt) return;
    await installEvt.prompt();
    await installEvt.userChoice.catch(() => null);
    setInstallEvt(null);
  };

  return (
    <>
      {/* Bottom tab bar */}
      <nav aria-label={nav('main_nav')} translate="no"
        className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-4px_20px_rgba(10,22,40,0.08)] pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-5 h-16 max-w-2xl mx-auto">
          {tabs.map(t => (
            <li key={t.href} className="flex">
              <Link href={t.href} aria-current={t.active ? 'page' : undefined}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold select-none transition active:scale-95 ${t.active ? 'text-[#0A1628]' : 'text-gray-500'}`}>
                {t.primary ? (
                  <span className={`-mt-6 w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg ring-4 ring-white ${t.active ? 'bg-[#0A1628] text-[#C9A84C]' : 'bg-[#C9A84C] text-[#0A1628]'}`}>
                    <t.Icon className="w-6 h-6" aria-hidden="true" />
                  </span>
                ) : (
                  <span className={`w-12 h-7 rounded-full flex items-center justify-center transition ${t.active ? 'bg-[#C9A84C]/20' : ''}`}>
                    <t.Icon className="w-[22px] h-[22px]" aria-hidden="true" strokeWidth={t.active ? 2.4 : 2} />
                  </span>
                )}
                <span className="truncate max-w-full px-1">{t.label}</span>
              </Link>
            </li>
          ))}
          <li className="flex">
            <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-haspopup="dialog"
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold select-none active:scale-95 ${open ? 'text-[#0A1628]' : 'text-gray-500'}`}>
              <span className={`w-12 h-7 rounded-full flex items-center justify-center ${open ? 'bg-[#C9A84C]/20' : ''}`}>
                <LayoutGrid className="w-[22px] h-[22px]" aria-hidden="true" />
              </span>
              <span>{nav('menu')}</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Menu bottom sheet */}
      {open && createPortal(
        <div className="lg:hidden fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={nav('menu')} translate="no">
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px] animate-[fadeIn_.15s_ease-out]" />
          <div className="absolute inset-x-0 bottom-0 max-h-[88dvh] bg-[#F7F8FA] rounded-t-3xl shadow-2xl flex flex-col animate-[sheetUp_.22s_ease-out] max-w-2xl mx-auto">
            <div className="flex items-center justify-between px-5 pt-3 pb-2">
              <span className="absolute left-1/2 -translate-x-1/2 top-2 w-10 h-1.5 rounded-full bg-gray-300" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[#0A1628] font-heading mt-2">{nav('menu')}</h2>
              <button ref={closeRef} type="button" onClick={() => setOpen(false)} aria-label={nav('close_menu')}
                className="mt-2 w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center text-gray-600 active:scale-95">
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5">
              <ul className="grid grid-cols-4 gap-2.5">
                {tiles.map(t => (
                  <li key={t.href}>
                    <Link href={t.href} aria-current={isActive(t.href) ? 'page' : undefined}
                      className={`flex flex-col items-center gap-1.5 p-2.5 rounded-2xl bg-white shadow-sm active:scale-95 transition ${isActive(t.href) ? 'ring-2 ring-[#C9A84C]' : ''}`}>
                      <span className="w-11 h-11 rounded-xl bg-[#0A1628] text-[#C9A84C] flex items-center justify-center">
                        <t.Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-semibold text-[#0A1628] text-center leading-tight line-clamp-2">{t.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>

              {institutes.length > 0 && (
                <section className="bg-white rounded-2xl shadow-sm p-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 px-1 mb-1">{nav('schools')}</h3>
                  <ul className="divide-y divide-gray-100">
                    {institutes.map(i => (
                      <li key={i.key}>
                        <Link href={`${base}/schools#${i.kind === 'vocational' ? 'vocational' : i.key}`} className="flex items-center gap-3 py-2.5 px-1 active:bg-gray-50 rounded-lg">
                          <span className="text-[11px] font-bold bg-[#C9A84C]/15 text-[#8a6d1f] rounded-md px-2 py-1 min-w-[4.5rem] text-center">{i.code}</span>
                          <span className="text-sm text-gray-700 leading-snug line-clamp-2">{i.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(contact.phone || contact.email || contact.whatsapp) && (
                <section className="grid grid-cols-3 gap-2.5">
                  {contact.phone && (
                    <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`} className="flex flex-col items-center gap-1 py-3 rounded-2xl bg-white shadow-sm active:scale-95 text-[#0A1628]">
                      <Phone className="w-5 h-5 text-[#C9A84C]" aria-hidden="true" /><span className="text-xs font-semibold">{nav('contact_us')}</span>
                    </a>
                  )}
                  {contact.email && (
                    <a href={`mailto:${contact.email}`} className="flex flex-col items-center gap-1 py-3 rounded-2xl bg-white shadow-sm active:scale-95 text-[#0A1628]">
                      <Mail className="w-5 h-5 text-[#C9A84C]" aria-hidden="true" /><span className="text-xs font-semibold">Email</span>
                    </a>
                  )}
                  {contact.whatsapp && (
                    <a href={contact.whatsapp} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1 py-3 rounded-2xl bg-white shadow-sm active:scale-95 text-[#0A1628]">
                      <SocialIcon platform="whatsapp" className="w-5 h-5 text-[#25D366]" /><span className="text-xs font-semibold">WhatsApp</span>
                    </a>
                  )}
                </section>
              )}

              <section className="bg-[#0A1628] rounded-2xl p-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#C9A84C] px-1 mb-2">{nav('language')}</h3>
                <LanguageGrid />
              </section>

              {social.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 px-1 mb-2">{nav('follow_us')}</h3>
                  <div className="flex flex-wrap gap-2.5">
                    {social.map(s => (
                      <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.platform}
                        className="w-11 h-11 rounded-full bg-white shadow-sm text-[#0A1628] flex items-center justify-center active:scale-95">
                        <SocialIcon platform={s.platform} />
                      </a>
                    ))}
                  </div>
                </section>
              )}

              {!standalone && (installEvt || isIos) && (
                <section className="bg-white rounded-2xl shadow-sm p-4 flex items-center gap-3">
                  <span className="w-11 h-11 rounded-xl bg-[#C9A84C]/15 text-[#8a6d1f] flex items-center justify-center flex-shrink-0">
                    <Download className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#0A1628]">{nav('install_app')}</p>
                    <p className="text-xs text-gray-500">
                      {installEvt ? nav('install_hint') : <>{nav('install_ios_1')} <Share className="inline w-3.5 h-3.5 -mt-0.5" aria-hidden="true" /> {nav('install_ios_2')}</>}
                    </p>
                  </div>
                  {installEvt && (
                    <button type="button" onClick={install} className="px-3 py-2 rounded-xl bg-[#0A1628] text-white text-sm font-semibold active:scale-95">{nav('install')}</button>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
