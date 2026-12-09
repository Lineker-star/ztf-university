import 'server-only';
import { getLocale, getMessages } from 'next-intl/server';
import { makeL, type LFn } from './phrases';

/** Inline phrase translator for async server components. */
export async function getL(locale?: string): Promise<LFn> {
  const loc = locale || (await getLocale());
  const messages = (await getMessages({ locale: loc })) as Record<string, unknown>;
  return makeL(loc, messages?.phrases as Record<string, unknown> | undefined);
}
