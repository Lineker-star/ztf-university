import { getRequestConfig } from 'next-intl/server';
import { notFound } from 'next/navigation';

export const locales = ['en', 'fr', 'es', 'de', 'pt', 'zh', 'ar', 'ko', 'nl', 'ru'] as const;
export type Locale = (typeof locales)[number];

type Messages = Record<string, unknown>;

/** Deep-merge `override` onto `base` so any key missing in a locale falls back to English. */
function merge(base: Messages, override: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(override)) {
    const b = base[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && b && typeof b === 'object' && !Array.isArray(b)
      ? merge(b as Messages, v as Messages)
      : v;
  }
  return out;
}

/** Admin overrides from Admin → Site Text & Translations ("nav.home" → value). Never throws. */
async function loadOverrides(locale: string): Promise<Messages> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || url.includes('placeholder')) return {};
  try {
    const res = await fetch(`${url}/rest/v1/site_translations?select=key,value&locale=eq.${locale}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return {};
    const rows = (await res.json()) as { key: string; value: string }[];
    const out: Messages = {};
    for (const { key: path, value } of rows) {
      if (!path || typeof value !== 'string' || !value.trim()) continue;
      const parts = path.split('.');
      let node = out;
      parts.slice(0, -1).forEach(p => { node = (node[p] = node[p] && typeof node[p] === 'object' ? node[p] : {}) as Messages; });
      node[parts[parts.length - 1]] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export default getRequestConfig(async ({ requestLocale }) => {
  const locale = await requestLocale;
  if (!locale || !locales.includes(locale as Locale)) notFound();
  const en = (await import('../../messages/en.json')).default as Messages;
  const [local, overrides] = await Promise.all([
    locale === 'en' ? Promise.resolve({} as Messages) : import(`../../messages/${locale}.json`).then(m => m.default as Messages),
    loadOverrides(locale),
  ]);
  const messages = merge(merge(en, local), overrides);
  return {
    locale,
    messages,
    timeZone: 'Africa/Douala',
    onError: () => { /* missing keys already fall back to English */ },
    getMessageFallback: ({ key }) => key.split('.').pop() || key,
  };
});
