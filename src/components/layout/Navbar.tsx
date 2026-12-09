'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useEffect, useRef, useId } from 'react';
import { ChevronDown, GraduationCap } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import InstallAppButton from '@/components/app/InstallAppButton';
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
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);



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
        <div className={`flex items-center justify-between gap-2 transition-all ${scrolled ? 'h-14 lg:h-16' : 'h-14 lg:h-20'}`}>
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
            <InstallAppButton variant="header" className="h-9 lg:h-10 lg:px-3" />
            <LanguageSwitcher />
            {admissionsOpen && (
              <Link href={`${base}/admission/apply`}
                className="hidden lg:inline-flex items-center gap-1.5 h-10 bg-[#C9A84C] text-[#0A1628] font-bold px-4 rounded-lg hover:bg-[#E8C96A] transition text-sm whitespace-nowrap shadow-lg shadow-[#C9A84C]/20">
                <GraduationCap className="w-4 h-4" aria-hidden="true" />{nav('apply')}
              </Link>
            )}
          </div>
        </div>
      </div>

    </nav>
  );
}
