'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import { Menu, X, ChevronDown, GraduationCap } from 'lucide-react';
import LanguageSwitcher, { LanguageGrid } from './LanguageSwitcher';
import SocialIcon from '@/components/shared/SocialIcon';
import type { SocialLink } from '@/lib/cms/types';
import { isOptimizable } from '@/lib/utils';

export interface NavInstitute { key: string; code: string; name: string; kind: string }
export interface Brand { name: string; short: string; tagline: string; description: string; logo: string }

type Item = { href: string; label: string; short?: string };

/** Small dropdown that closes on outside click / Escape. */
function Dropdown({ label, active, children, align = 'start', wide }: {
  label: string; active: boolean; children: (close: () => void) => React.ReactNode; align?: 'start' | 'end'; wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setOpen(false); }
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={id}
        className={`flex items-center gap-1 px-3 py-2 rounded-lg text-[13.5px] font-medium whitespace-nowrap transition ${active || open ? 'text-[#C9A84C] bg-white/5' : 'text-gray-200 hover:text-white hover:bg-white/10'}`}>
        {label}
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className={`absolute top-full mt-2 ${align === 'end' ? 'end-0' : 'start-0'} ${wide ? 'w-[22rem]' : 'w-56'} bg-[#0D1F3C] border border-[#C9A84C]/30 rounded-xl shadow-2xl z-50 overflow-hidden py-1.5`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export default function Navbar({ brand, institutes, social, admissionsOpen }: {
  brand: Brand; institutes: NavInstitute[]; social: SocialLink[]; admissionsOpen: boolean;
}) {
  const locale = useLocale();
  const nav = useTranslations('nav');
  const pathname = usePathname() || '';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [schoolsOpenMobile, setSchoolsOpenMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setMobileOpen(false); }

  useEffect(() => {
    if (!mobileOpen) return;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
  }, [mobileOpen]);

  const base = `/${locale}`;
  const schoolsMenu: (Item & { sub?: string } | null)[] = [
    { href: `${base}/schools`, label: nav('overview') },
    ...institutes.filter(i => i.kind !== 'vocational').map(i => ({ href: `${base}/schools#${i.key}`, label: i.code, sub: i.name })),
    null,
    { href: `${base}/schools/programs`, label: nav('programs_fees') },
    { href: `${base}/schools#vocational`, label: nav('vocational') },
  ];
  const primary: Item[] = [
    { href: `${base}/about`, label: nav('about'), short: nav('about_short') },
    { href: `${base}/admission`, label: nav('admission') },
    { href: `${base}/faculty`, label: nav('faculty'), short: nav('faculty_short') },
    { href: `${base}/research`, label: nav('research'), short: nav('research_short') },
  ];
  const secondary: Item[] = [
    { href: `${base}/blog`, label: nav('blog') },
    { href: `${base}/gallery`, label: nav('gallery') },
    { href: `${base}/media`, label: nav('media') },
    { href: `${base}/contact`, label: nav('contact') },
  ];

  const isActive = (href: string) => {
    const clean = href.split('#')[0].split('?')[0];
    return clean === base ? pathname === base : pathname === clean || pathname.startsWith(`${clean}/`);
  };
  const linkCls = (href: string) =>
    `px-3 py-2 rounded-lg text-[13.5px] font-medium whitespace-nowrap transition ${isActive(href) ? 'text-[#C9A84C] bg-white/5' : 'text-gray-200 hover:text-white hover:bg-white/10'}`;
  const dropLink = 'block px-4 py-2.5 text-sm text-gray-200 hover:bg-[#C9A84C]/10 hover:text-white transition';

  return (
    <nav aria-label={nav('main_nav')} translate="no"
      className={`transition-all duration-300 ${scrolled ? 'bg-[#0A1628]/95 shadow-xl backdrop-blur-md' : 'bg-[#0A1628]'}`}>
      <div className="max-w-[90rem] mx-auto px-3 sm:px-6 lg:px-8">
        <div className={`flex items-center justify-between gap-2 transition-all ${scrolled ? 'h-16' : 'h-16 lg:h-20'}`}>
          {/* Brand */}
          <Link href={base} className="flex items-center gap-2.5 flex-shrink min-w-0" aria-label={`${brand.name} — ${nav('home')}`}>
            <Image src={brand.logo} alt="" width={52} height={52} priority unoptimized={!isOptimizable(brand.logo)}
              className={`object-contain flex-shrink-0 transition-all ${scrolled ? 'w-10 h-10' : 'w-10 h-10 lg:w-12 lg:h-12'}`} />
            <span className="min-w-0 lg:hidden xl:block">
              <span className="block text-white font-bold text-[13px] sm:text-sm leading-tight font-heading truncate max-w-[9.5rem] sm:max-w-[16rem] xl:max-w-[13rem] 2xl:max-w-none">
                {brand.name}
              </span>
              <span className="block text-[#C9A84C] text-[11px] sm:text-xs truncate max-w-[9.5rem] sm:max-w-[16rem]">{brand.short}</span>
            </span>
          </Link>

          {/* Desktop menu */}
          <div className="hidden lg:flex items-center gap-0.5 min-w-0">
            <Link href={base} className={`${linkCls(base)} hidden 2xl:inline-flex`} aria-current={pathname === base ? 'page' : undefined}>{nav('home')}</Link>
            <Link href={primary[0].href} className={linkCls(primary[0].href)} aria-current={isActive(primary[0].href) ? 'page' : undefined}>
              <span className="2xl:hidden">{primary[0].short}</span><span className="hidden 2xl:inline">{primary[0].label}</span>
            </Link>
            <Dropdown label={nav('schools_short')} active={isActive(`${base}/schools`)} wide>
              {close => schoolsMenu.map((item, i) => item === null
                ? <div key={`d${i}`} className="border-t border-white/10 my-1.5" role="separator" />
                : (
                  <Link key={item.href} href={item.href} onClick={close} className={dropLink}>
                    <span className="font-semibold">{item.label}</span>
                    {item.sub && <span className="block text-xs text-gray-400 truncate">{item.sub}</span>}
                  </Link>
                ))}
            </Dropdown>
            {primary.slice(1).map(l => (
              <Link key={l.href} href={l.href} className={linkCls(l.href)} aria-current={isActive(l.href) ? 'page' : undefined}>
                {l.short ? <><span className="2xl:hidden">{l.short}</span><span className="hidden 2xl:inline">{l.label}</span></> : l.label}
              </Link>
            ))}
            {/* Wide screens: everything inline. Laptops: secondary items under "More". */}
            <div className="hidden 2xl:flex items-center gap-0.5">
              {secondary.map(l => (
                <Link key={l.href} href={l.href} className={linkCls(l.href)} aria-current={isActive(l.href) ? 'page' : undefined}>{l.label}</Link>
              ))}
            </div>
            <div className="2xl:hidden">
              <Dropdown label={nav('more')} active={secondary.some(l => isActive(l.href))} align="end">
                {close => secondary.map(l => (
                  <Link key={l.href} href={l.href} onClick={close} aria-current={isActive(l.href) ? 'page' : undefined}
                    className={`${dropLink} ${isActive(l.href) ? 'text-[#C9A84C]' : ''}`}>{l.label}</Link>
                ))}
              </Dropdown>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            {social.length > 0 && (
              <div className="hidden 2xl:flex items-center">
                {social.slice(0, 3).map(s => (
                  <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.platform}
                    className="p-2 text-gray-400 hover:text-[#C9A84C] transition"><SocialIcon platform={s.platform} /></a>
                ))}
              </div>
            )}
            <LanguageSwitcher className="hidden sm:block" />
            {admissionsOpen && (
              <Link href={`${base}/admission/apply`}
                className="hidden md:inline-flex items-center gap-1.5 h-10 bg-[#C9A84C] text-[#0A1628] font-bold px-4 rounded-lg hover:bg-[#E8C96A] transition text-sm whitespace-nowrap shadow-lg shadow-[#C9A84C]/20">
                <GraduationCap className="w-4 h-4" aria-hidden="true" />{nav('apply')}
              </Link>
            )}
            <button type="button" onClick={() => setMobileOpen(true)} aria-expanded={mobileOpen} aria-controls={menuId}
              aria-label={nav('open_menu')}
              className="lg:hidden w-11 h-11 flex items-center justify-center text-white hover:bg-white/10 rounded-lg transition">
              <Menu className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile / tablet slide-in menu */}
      {mobileOpen && createPortal(
        <div className="lg:hidden fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={nav('main_nav')} id={menuId} translate="no">
          <button type="button" tabIndex={-1} aria-hidden="true" className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fadeIn_.15s_ease-out]"
            onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 end-0 w-full max-w-sm bg-[#0A1628] shadow-2xl flex flex-col animate-[slideIn_.2s_ease-out]">
            <div className="flex items-center justify-between h-16 px-4 border-b border-white/10 flex-shrink-0">
              <Link href={base} className="flex items-center gap-2 min-w-0" onClick={() => setMobileOpen(false)}>
                <Image src={brand.logo} alt="" width={36} height={36} className="w-9 h-9 object-contain" unoptimized={!isOptimizable(brand.logo)} />
                <span className="text-white font-bold text-sm truncate">{brand.short || brand.name}</span>
              </Link>
              <button ref={closeRef} type="button" onClick={() => setMobileOpen(false)} aria-label={nav('close_menu')}
                className="w-11 h-11 flex items-center justify-center text-white hover:bg-white/10 rounded-lg">
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
              <ul className="space-y-0.5">
                {[{ href: base, label: nav('home') }, primary[0]].map(l => (
                  <li key={l.href}>
                    <Link href={l.href} aria-current={isActive(l.href) ? 'page' : undefined}
                      className={`flex items-center min-h-[48px] px-4 rounded-lg text-[15px] transition ${isActive(l.href) ? 'bg-[#C9A84C]/15 text-[#C9A84C] font-semibold' : 'text-gray-100 hover:bg-white/10'}`}>{l.label}</Link>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => setSchoolsOpenMobile(o => !o)} aria-expanded={schoolsOpenMobile}
                    className={`w-full flex items-center justify-between min-h-[48px] px-4 rounded-lg text-[15px] transition ${isActive(`${base}/schools`) ? 'text-[#C9A84C] font-semibold' : 'text-gray-100 hover:bg-white/10'}`}>
                    {nav('schools')}
                    <ChevronDown className={`w-4 h-4 transition-transform ${schoolsOpenMobile ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                  {schoolsOpenMobile && (
                    <ul className="ms-4 border-s border-[#C9A84C]/30 ps-2 my-1">
                      {schoolsMenu.map(item => item && (
                        <li key={item.href}>
                          <Link href={item.href} onClick={() => setMobileOpen(false)} className="block px-3 py-2.5 rounded-lg text-sm text-gray-300 hover:text-white hover:bg-white/5">
                            <span className="font-medium">{item.label}</span>
                            {item.sub && <span className="block text-xs text-gray-500">{item.sub}</span>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
                {[...primary.slice(1), ...secondary].map(l => (
                  <li key={l.href}>
                    <Link href={l.href} aria-current={isActive(l.href) ? 'page' : undefined}
                      className={`flex items-center min-h-[48px] px-4 rounded-lg text-[15px] transition ${isActive(l.href) ? 'bg-[#C9A84C]/15 text-[#C9A84C] font-semibold' : 'text-gray-100 hover:bg-white/10'}`}>{l.label}</Link>
                  </li>
                ))}
              </ul>

              <div className="mt-6 px-1">
                <p className="text-[#C9A84C] text-xs font-bold uppercase tracking-wider mb-2 px-1">{nav('language')}</p>
                <LanguageGrid />
              </div>

              {social.length > 0 && (
                <div className="mt-6 px-1">
                  <p className="text-[#C9A84C] text-xs font-bold uppercase tracking-wider mb-2 px-1">{nav('follow_us')}</p>
                  <div className="flex flex-wrap gap-2">
                    {social.map(s => (
                      <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.platform}
                        className="w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-[#C9A84C] hover:text-[#0A1628] transition">
                        <SocialIcon platform={s.platform} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {admissionsOpen && (
              <div className="p-4 border-t border-white/10 flex-shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <Link href={`${base}/admission/apply`}
                  className="flex items-center justify-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold min-h-[48px] rounded-lg hover:bg-[#E8C96A] transition">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />{nav('apply')}
                </Link>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </nav>
  );
}
