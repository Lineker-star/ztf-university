import type { MetadataRoute } from 'next';
import { locales } from '@/lib/i18n/request';
import { getBlogPosts } from '@/lib/cms';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://ztf-university.vercel.app';
const PAGES = ['', '/about', '/schools', '/schools/programs', '/faculty', '/research', '/careers', '/admission', '/admission/apply',
  '/media', '/gallery', '/blog', '/contact', '/privacy', '/terms'];

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getBlogPosts();
  const main = ['en', 'fr'];
  const entries: MetadataRoute.Sitemap = [];
  for (const path of PAGES) {
    for (const l of main) {
      entries.push({
        url: `${SITE_URL}/${l}${path}`,
        changeFrequency: path === '' || path === '/blog' ? 'weekly' : 'monthly',
        priority: path === '' ? 1 : path.startsWith('/admission') || path.startsWith('/schools') ? 0.9 : 0.6,
        alternates: { languages: Object.fromEntries(locales.map(x => [x, `${SITE_URL}/${x}${path}`])) },
      });
    }
  }
  for (const p of posts) {
    for (const l of main) {
      entries.push({ url: `${SITE_URL}/${l}/blog/${p.slug}`, lastModified: p.published_at || undefined, changeFrequency: 'yearly', priority: 0.5 });
    }
  }
  return entries;
}
