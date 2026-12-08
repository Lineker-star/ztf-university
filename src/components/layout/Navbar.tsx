'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useEffect, useRef, useId } from 'react';
import { Menu, X, ChevronDown } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import SocialIcon from '@/components/shared/SocialIcon';
import type { SocialLink } from '@/lib/cms/types';
import { isOptimizable } from '@/lib/utils';

export interface NavInstitute { key: string; code: string; name: string; kind: string }
export interface Brand { name: string; short: string; tagline: string; description: string; logo: string }

export default function Navbar({ brand, institutes, social, admissionsOpen }: {
  brand: Brand; institutes: NavInstitute[]; social: SocialLink[]; admissionsOpen: boolean;
}) {
  const locale = useLocale();
  const nav = useTranslations('nav');
  const pathname = usePathname();
  const fr = locale === 'fr';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [schoolsOpen, setSchoolsOpen] = useState(false);
  const schoolsRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const dropId = useId();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close menus on navigation.
  useEffect(() => { setMobileOpen(false); setSchoolsOpen(false); }, [pathname]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (schoolsRef.current && !schoolsRef.current.contains(e.target as Node)) setSchoolsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSchoolsOpen(false); setMobileOpen(false); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, []);

  // Lock body scroll while the mobile menu is open.
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const base = `/${locale}`;
  const schoolsMenu: ({ href: string; label: string; sub?: string } | null)[] = [
    { href: `${base}/schools`, label: fr ? "Vue d'ensemble" : 'Overview' },
    ...institutes.filter(i => i.kind !== 'vocational').map(i => ({ href: `${base}/schools#${i.key}`, label: i.code, sub: i.name })),
    null,
    { href: `${base}/schools/programs`, label: fr ? 'Programmes & frais' : 'Programmes & Fees' },
    { href: `${base}/schools#vocational`, label: fr ? 'Formation professionnelle' : 'Vocational Training' },
  ];
  const links = [
    { href: `${base}/faculty`, label: nav('faculty') },
    { href: `${base}/research`, label: nav('research') },
    { href: `${base}/admission`, label: nav('admission') },
    { href: `${base}/media`, label: fr ? 'Médias' : 'Media' },
    { href: `${base}/blog`, label: nav('blog') },
    { href: `${base}/contact`, label: nav('contact') },
  ];
  const isActive = (href: string) => href === base ? pathname === base : pathname?.startsWith(href.split('#')[0].split('?')[0]);
  const linkCls = (href: string) =>
    `px-2.5 py-2 rounded-lg text-[13px] font-medium transition ${isActive(href) ? 'text-[#C9A84C] bg-white/5' : 'text-gray-300 hover:text-white hover:bg-white/10'}`;

  return (
    <nav aria-label={fr ? 'Navigation principale' : 'Main navigation'}
      className={`transition-all duration-300 ${scrolled ? 'bg-[#0A1628]/95 shadow-xl backdrop-blur-md' : 'bg-[#0A1628]'}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 lg:h-20 gap-3">
          <Link href={base} className="flex items-center gap-3 flex-shrink-0 min-w-0" aria-label={`${brand.name} — ${nav('home')}`}>
            <Image src={brand.logo} alt="" width={52} height={52} className="object-contain w-11 h-11 lg:w-[52px] lg:h-[52px]" priority
              unoptimized={!isOptimizable(brand.logo)} />
            <div className="hidden sm:block min-w-0">
              <div className="text-white font-bold text-sm leading-tight font-heading truncate">{brand.name}</div>
              <div className="text-[#C9A84C] text-xs truncate">{brand.short}</div>
            </div>
          </Link>

          <div className="hidden xl:flex items-center gap-0.5">
            <Link href={base} className={linkCls(base)} aria-current={pathname === base ? 'page' : undefined}>{nav('home')}</Link>
            <Link href={`${base}/about`} className={linkCls(`${base}/about`)}>{fr ? 'À propos' : 'About'}</Link>
            <div className="relative" ref={schoolsRef}>
              <button type="button" onClick={() => setSchoolsOpen(o => !o)} aria-expanded={schoolsOpen} aria-controls={dropId}
                className={`flex items-center gap-1 ${linkCls(`${base}/schools`)}`}>
                {nav('schools')}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${schoolsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {schoolsOpen && (
                <div id={dropId} className="absolute top-full left-0 mt-2 w-80 bg-[#0D1F3C] border border-[#C9A84C]/30 rounded-xl shadow-2xl z-50 overflow-hidden py-1">
                  {schoolsMenu.map((item, i) => item === null
                    ? <div key={`d${i}`} className="border-t border-white/10 my-1" role="separator" />
                    : (
                      <Link key={item.href} href={item.href} onClick={() => setSchoolsOpen(false)}
                        className="block px-4 py-2.5 text-sm text-gray-200 hover:bg-[#C9A84C]/10 hover:text-white transition">
                        <span className="font-semibold">{item.label}</span>
                        {item.sub && <span className="block text-xs text-gray-400 truncate">{item.sub}</span>}
                      </Link>
                    ))}
                </div>
              )}
            </div>
            {links.map(l => <Link key={l.href} href={l.href} className={linkCls(l.href)}>{l.label}</Link>)}
          </div>

          <div className="flex items-center gap-2">
            {social.length > 0 && (
              <div className="hidden 2xl:flex items-center gap-1 mr-1">
                {social.slice(0, 4).map(s => (
                  <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.platform}
                    className="p-2 text-gray-400 hover:text-[#C9A84C] transition"><SocialIcon platform={s.platform} /></a>
                ))}
              </div>
            )}
            <LanguageSwitcher />
            {admissionsOpen && (
              <Link href={`${base}/admission/apply`}
                className="hidden sm:inline-flex items-center bg-[#C9A84C] text-[#0A1628] font-bold px-4 py-2 rounded-lg hover:bg-[#E8C96A] transition text-sm">
                {nav('apply')}
              </Link>
            )}
            <button type="button" onClick={() => setMobileOpen(o => !o)} aria-expanded={mobileOpen} aria-controls={menuId}
              aria-label={mobileOpen ? (fr ? 'Fermer le menu' : 'Close menu') : (fr ? 'Ouvrir le menu' : 'Open menu')}
              className="xl:hidden p-2 text-white hover:bg-white/10 rounded-lg transition">
              {mobileOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div id={menuId} className="xl:hidden bg-[#0A1628] border-t border-white/10">
          <div className="px-4 py-4 space-y-1 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain">
            {[{ href: base, label: nav('home') }, { href: `${base}/about`, label: fr ? 'À propos' : 'About' }].map(l => (
              <Link key={l.href} href={l.href} className="block text-gray-200 hover:text-white hover:bg-white/10 px-4 py-3 rounded-lg transition">{l.label}</Link>
            ))}
            <div className="px-4 py-2">
              <p className="text-[#C9A84C] text-xs font-bold uppercase tracking-wider mb-1">{nav('schools')}</p>
              {schoolsMenu.map(item => item && (
                <Link key={item.href} href={item.href} className="block text-gray-300 hover:text-white px-2 py-2 text-sm transition">
                  {item.label}{item.sub && <span className="text-gray-500"> — {item.sub}</span>}
                </Link>
              ))}
            </div>
            {links.map(l => (
              <Link key={l.href} href={l.href} className="block text-gray-200 hover:text-white hover:bg-white/10 px-4 py-3 rounded-lg transition">{l.label}</Link>
            ))}
            {admissionsOpen && (
              <Link href={`${base}/admission/apply`}
                className="block text-center bg-[#C9A84C] text-[#0A1628] font-bold px-4 py-3 rounded-lg hover:bg-[#E8C96A] transition mt-4">
                {nav('apply')}
              </Link>
            )}
            {social.length > 0 && (
              <div className="flex justify-center gap-2 pt-4">
                {social.map(s => (
                  <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.platform}
                    className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-[#C9A84C] hover:text-[#0A1628] transition">
                    <SocialIcon platform={s.platform} />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
