import { useLocale, useMessages } from 'next-intl';
import { makeL, type LFn } from './phrases';

/** Inline phrase translator for client components and non-async server components. */
export function useL(): LFn {
  const locale = useLocale();
  const messages = useMessages() as Record<string, unknown>;
  return makeL(locale, messages?.phrases as Record<string, unknown> | undefined);
}
