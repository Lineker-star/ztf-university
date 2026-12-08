'use client';
import { useEffect } from 'react';

/**
 * Machine-translates page content for languages the CMS does not store natively.
 *
 * Content is authored in English and French. For the other 8 site languages the
 * interface (menus, buttons, headings) comes from curated translation files and is
 * marked translate="no"; the remaining content — including everything admins write
 * in the CMS — is translated in the visitor's browser by the Google Translate element.
 * Admins can switch this off in Admin → Site Text & Translations.
 */
const TARGET: Record<string, string> = { es: 'es', de: 'de', pt: 'pt', zh: 'zh-CN', ar: 'ar', ko: 'ko', nl: 'nl', ru: 'ru' };

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: { translate?: { TranslateElement: new (opts: Record<string, unknown>, el: string) => unknown } };
    __ztfDomPatched?: boolean;
  }
}

function clearCookie() {
  const host = window.location.hostname;
  const exp = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
  for (const domain of ['', `; domain=${host}`, `; domain=.${host}`]) document.cookie = `googtrans=; ${exp}; path=/${domain}`;
}

/** Google Translate wraps text nodes in <font>; keep React's DOM operations from crashing on that. */
function patchDom() {
  if (window.__ztfDomPatched || typeof Node !== 'function') return;
  window.__ztfDomPatched = true;
  const proto = Node.prototype as unknown as {
    removeChild: <T extends Node>(child: T) => T;
    insertBefore: <T extends Node>(node: T, ref: Node | null) => T;
  };
  const remove = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return remove.call(this, child) as T;
  };
  const insert = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return node;
    return insert.call(this, node, ref) as T;
  };
}

export default function AutoTranslate({ locale, enabled }: { locale: string; enabled: boolean }) {
  useEffect(() => {
    const target = enabled ? TARGET[locale] : undefined;
    if (!target) {
      if (document.cookie.includes('googtrans=')) {
        clearCookie();
        const html = document.documentElement;
        if (html.classList.contains('translated-ltr') || html.classList.contains('translated-rtl')) window.location.reload();
      }
      return;
    }
    patchDom();
    document.cookie = `googtrans=/en/${target}; path=/; samesite=lax`;
    if (document.getElementById('gt-script')) return;
    window.googleTranslateElementInit = () => {
      if (!window.google?.translate) return;
      new window.google.translate.TranslateElement(
        { pageLanguage: 'en', includedLanguages: Object.values(TARGET).join(','), autoDisplay: false },
        'gt-el',
      );
    };
    const s = document.createElement('script');
    s.id = 'gt-script';
    s.async = true;
    s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    document.body.appendChild(s);
  }, [locale, enabled]);

  return <div id="gt-el" aria-hidden="true" />;
}
