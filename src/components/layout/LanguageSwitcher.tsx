'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';

export const LANGUAGES = [
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { code: 'pt', label: 'Português', flag: '🇵🇹' },
  { code: 'zh', label: '中文', flag: '🇨🇳' },
  { code: 'ar', label: 'العربية', flag: '🇸🇦' },
  { code: 'ko', label: '한국어', flag: '🇰🇷' },
  { code: 'nl', label: 'Nederlands', flag: '🇳🇱' },
  { code: 'ru', label: 'Русский', flag: '🇷🇺' },
];

/** Languages whose page content is machine-translated in the browser (see AutoTranslate). */
const NATIVE = new Set(['en', 'fr']);

function useSwitch() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname() || `/${locale}`;
  return (code: string) => {
    if (code === locale) return;
    const segments = pathname.split('/');
    segments[1] = code;
    const target = segments.join('/') + (typeof window !== 'undefined' ? window.location.search + window.location.hash : '');
    try { document.cookie = `NEXT_LOCALE=${code}; path=/; max-age=31536000; samesite=lax`; } catch { /* ignore */ }
    // Machine-translated pages need a fresh load so the translator starts (or stops) cleanly.
    if (!NATIVE.has(code) || !NATIVE.has(locale)) window.location.assign(target);
    else router.push(target);
  };
}

/** Compact dropdown used in the header. */
export default function LanguageSwitcher({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  const locale = useLocale();
  const nav = useTranslations('nav');
  const switchTo = useSwitch();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = LANGUAGES.find(l => l.code === locale) || LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className={`relative ${className}`} ref={ref} translate="no">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={listId}
        aria-label={`${nav('language')}: ${current.label}`}
        className={`flex items-center gap-1 rounded-full border border-[#C9A84C]/40 text-white hover:bg-[#C9A84C]/10 transition ${compact ? 'h-8 px-2' : 'h-10 px-2.5 gap-1.5 rounded-lg'}`}>
        <Globe className="w-4 h-4 text-[#C9A84C]" aria-hidden="true" />
        <span className={`${compact ? 'text-xs' : 'text-sm'} font-semibold uppercase`}>{current.code}</span>
        {!compact && <span className="hidden 2xl:inline text-sm text-gray-300">· {current.label}</span>}
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <ul id={listId} role="list"
          className="absolute end-0 mt-2 w-52 max-h-[70vh] overflow-y-auto bg-[#0D1F3C] border border-[#C9A84C]/30 rounded-xl shadow-2xl z-50 py-1">
          {LANGUAGES.map(lang => (
            <li key={lang.code}>
              <button type="button" lang={lang.code} onClick={() => { setOpen(false); switchTo(lang.code); }}
                aria-current={lang.code === locale ? 'true' : undefined}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-start hover:bg-[#C9A84C]/10 transition ${lang.code === locale ? 'text-[#C9A84C] font-semibold' : 'text-white'}`}>
                <span aria-hidden="true">{lang.flag}</span>
                <span className="flex-1">{lang.label}</span>
                {lang.code === locale && <Check className="w-4 h-4" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Full grid of languages, used inside the mobile menu. */
export function LanguageGrid() {
  const locale = useLocale();
  const switchTo = useSwitch();
  return (
    <div className="grid grid-cols-2 gap-2" translate="no">
      {LANGUAGES.map(lang => (
        <button key={lang.code} type="button" lang={lang.code} onClick={() => switchTo(lang.code)}
          aria-current={lang.code === locale ? 'true' : undefined}
          className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm border transition ${lang.code === locale
            ? 'border-[#C9A84C] bg-[#C9A84C]/15 text-[#C9A84C] font-semibold'
            : 'border-white/10 text-gray-200 hover:bg-white/10'}`}>
          <span aria-hidden="true">{lang.flag}</span>{lang.label}
        </button>
      ))}
    </div>
  );
}
