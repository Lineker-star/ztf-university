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

export default getRequestConfig(async ({ requestLocale }) => {
  const locale = await requestLocale;
  if (!locale || !locales.includes(locale as Locale)) notFound();
  const en = (await import('../../messages/en.json')).default as Messages;
  const messages = locale === 'en'
    ? en
    : merge(en, (await import(`../../messages/${locale}.json`)).default as Messages);
  return {
    locale,
    messages,
    timeZone: 'Africa/Douala',
    onError: () => { /* missing keys already fall back to English */ },
    getMessageFallback: ({ key }) => key.split('.').pop() || key,
  };
});
