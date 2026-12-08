import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BlogPostClient from './BlogPostClient';
import { getBlogPost, getBlogPosts, getSettings } from '@/lib/cms';
import { sanitizeRichText } from '@/lib/sanitize';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  const post = await getBlogPost(slug);
  if (!post) return {};
  const fr = locale === 'fr';
  const title = fr ? post.title_fr : post.title_en;
  const description = fr ? post.excerpt_fr : post.excerpt_en;
  return {
    title, description,
    alternates: { canonical: `/${locale}/blog/${slug}` },
    openGraph: { type: 'article', title, description, publishedTime: post.published_at, images: post.cover_image ? [{ url: post.cover_image }] : undefined },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  const [post, posts, settings] = await Promise.all([getBlogPost(slug), getBlogPosts(), getSettings()]);
  if (!post) notFound();
  const fr = locale === 'fr';
  const html = sanitizeRichText((fr ? post.content_fr : post.content_en) || post.content_en || post.content_fr);
  const related = posts.filter(p => p.slug !== slug && p.category === post.category).concat(posts.filter(p => p.slug !== slug && p.category !== post.category)).slice(0, 3);
  return <BlogPostClient post={post} html={html} related={related} locale={locale} academicYear={settings.academic_year} admissionsOpen={settings.admissions_open !== 'false'} />;
}
