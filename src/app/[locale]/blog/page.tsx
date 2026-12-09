import { getL } from '@/lib/i18n/getL';
import type { Metadata } from 'next';
import BlogPageClient from './BlogPageClient';
import CmsHero from '@/components/shared/CmsHero';
import AdBanner from '@/components/publicity/AdBanner';
import { adsFor, getAds, getBlogPosts } from '@/lib/cms';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? 'Blog & Actualités | IU-ZTF' : 'Blog & News | ZTF University Institute', alternates: { canonical: `/${locale}/blog` } };
}

export default async function BlogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const fr = locale === 'fr';
  const L = await getL(locale);
  const [posts, ads] = await Promise.all([getBlogPosts(), getAds()]);
  return (
    <>
      <CmsHero pageKey="blog" locale={locale} fallbackImage="/images/4.jpg"
        fallbackTitle={L('Blog & News', 'Blog & Actualités')}
        fallbackSubtitle={L('Latest updates from ZTF University Institute', "Les dernières nouvelles de l'Institut Universitaire ZTF")} />
      <AdBanner ads={adsFor(ads, 'page_top', 'blog')} locale={locale} />
      <BlogPageClient locale={locale} posts={posts} />
    </>
  );
}
