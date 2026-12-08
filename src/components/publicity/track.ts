/** Fire-and-forget ad analytics. Ignores non-database ads (legacy/fallback ids). */
export function trackAd(id: string, kind: 'impression' | 'click') {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  try {
    const body = JSON.stringify({ id, kind });
    if (kind === 'click' && navigator.sendBeacon) {
      navigator.sendBeacon('/api/ads/track', new Blob([body], { type: 'application/json' }));
      return;
    }
    fetch('/api/ads/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch { /* ignore */ }
}

/** Resolve CMS links: "/admission" → "/en/admission"; absolute URLs untouched. */
export function localizeHref(href: string, locale: string): string {
  if (!href) return '';
  if (/^(https?:|mailto:|tel:|#)/i.test(href)) return href;
  const path = href.startsWith('/') ? href : `/${href}`;
  if (/^\/(en|fr|es|de|pt|zh|ar|ko|nl|ru)(\/|$)/.test(path)) return path;
  return `/${locale}${path}`;
}

export const AD_THEMES: Record<string, { bar: string; card: string; button: string; text: string }> = {
  gold: { bar: 'bg-[#C9A84C] text-[#0A1628]', card: 'bg-gradient-to-br from-[#C9A84C] to-[#E8C96A] text-[#0A1628]', button: 'bg-[#0A1628] text-white hover:bg-[#162845]', text: 'text-[#0A1628]/80' },
  navy: { bar: 'bg-[#0A1628] text-white', card: 'bg-gradient-to-br from-[#0A1628] to-[#162845] text-white', button: 'bg-[#C9A84C] text-[#0A1628] hover:bg-[#E8C96A]', text: 'text-gray-300' },
  success: { bar: 'bg-green-700 text-white', card: 'bg-gradient-to-br from-green-700 to-green-600 text-white', button: 'bg-white text-green-800 hover:bg-green-50', text: 'text-green-50' },
  info: { bar: 'bg-blue-700 text-white', card: 'bg-gradient-to-br from-blue-700 to-blue-600 text-white', button: 'bg-white text-blue-800 hover:bg-blue-50', text: 'text-blue-50' },
  warning: { bar: 'bg-amber-500 text-[#0A1628]', card: 'bg-gradient-to-br from-amber-500 to-amber-400 text-[#0A1628]', button: 'bg-[#0A1628] text-white hover:bg-[#162845]', text: 'text-[#0A1628]/80' },
  urgent: { bar: 'bg-red-700 text-white', card: 'bg-gradient-to-br from-red-700 to-red-600 text-white', button: 'bg-white text-red-800 hover:bg-red-50', text: 'text-red-50' },
  light: { bar: 'bg-white text-[#0A1628] border-b border-gray-200', card: 'bg-white text-[#0A1628] border border-gray-200', button: 'bg-[#0A1628] text-white hover:bg-[#162845]', text: 'text-gray-600' },
};

export const themeOf = (t: string) => AD_THEMES[t] || AD_THEMES.gold;
