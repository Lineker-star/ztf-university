import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/admin';
import { isSameOrigin } from '@/lib/security';
import { createPublicClient } from '@/lib/supabase/public';
import {
  getAcademicStructureRaw, getAdsRaw, getAnnouncementsRaw, getBlogPostsRaw, getFacultyRaw, getGalleryRaw, getResearchRaw, getSettingsRaw,
} from '@/lib/cms';
import { hasAnyProvider } from '@/lib/ai/router';
import { collectTexts, isMtLocale, MT_LOCALES, translateAll } from '@/lib/i18n/translate';

export const maxDuration = 60;

/** All English website content that visitors can see (CMS tables + settings). */
async function allContent(): Promise<string[]> {
  const supabase = createPublicClient();
  const extra = async (table: string) => {
    if (!supabase) return [];
    const { data } = await supabase.from(table).select('*');
    return (data || []).map(r => {
      let d = (r as Record<string, unknown>).data;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = null; } }
      return { ...r, data: d };
    });
  };
  const [settings, academic, ads, announcements, blog, faculty, gallery, research, pages, heroes] = await Promise.all([
    getSettingsRaw(), getAcademicStructureRaw(), getAdsRaw(), getAnnouncementsRaw(), getBlogPostsRaw(), getFacultyRaw(),
    getGalleryRaw(), getResearchRaw(), extra('cms_page_content'), extra('cms_hero_sections'),
  ]);
  return collectTexts([settings, academic, ads, announcements, blog, faculty, gallery, research, pages, heroes]);
}

/**
 * Admin → Site Text & Translations → "Translate all content now".
 * Body: { locale: 'es' | … , redo?: boolean }. One language per call (the
 * page calls it for each language and repeats until done === total).
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const body = await req.json().catch(() => ({})) as { locale?: string; redo?: boolean };
  const locale = body.locale || '';
  if (!isMtLocale(locale)) return NextResponse.json({ error: `locale must be one of ${MT_LOCALES.join(', ')}` }, { status: 400 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' }, { status: 500 });

  const texts = await allContent();
  const result = await translateAll(texts, locale, 48_000, Boolean(body.redo));
  if (result.done >= result.total) revalidatePath(`/${locale}`, 'layout');
  return NextResponse.json({ ...result, provider: (await hasAnyProvider()) ? 'ai' : 'google' });
}
