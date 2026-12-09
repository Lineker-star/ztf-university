import { useL } from '@/lib/i18n/useL';
import Link from 'next/link';
import Image from 'next/image';
import { useLocale } from 'next-intl';
import { Calendar, ArrowRight } from 'lucide-react';
import type { BlogPostSummary } from '@/lib/cms/types';
import { BLOG_CATEGORIES } from '@/data/blog';
import { isOptimizable } from '@/lib/utils';

export default function LatestNews({ posts }: { posts: BlogPostSummary[] }) {
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();
  if (!posts.length) return null;
  const cat = (k: string) => { const c = BLOG_CATEGORIES.find(c => c.key === k); return c ? (L(c.en, c.fr)) : k; };

  return (
    <section className="py-8 sm:py-20 bg-white" aria-labelledby="news-heading">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-10 gap-4">
          <div>
            <h2 id="news-heading" className="text-3xl font-bold text-[#0A1628] font-heading mb-2">{L('Latest News', 'Actualités récentes')}</h2>
            <div className="h-1 w-12 bg-[#C9A84C] rounded-full" />
          </div>
          <Link href={`/${locale}/blog`} className="flex items-center gap-1 text-[#A8893E] font-semibold hover:gap-2 transition-all text-sm whitespace-nowrap">
            {L('View all', 'Voir tout')} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-4 -mx-4 px-4 pb-2 md:mx-0 md:px-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible [&>*]:min-w-[80%] [&>*]:snap-start md:[&>*]:min-w-0">
          {posts.slice(0, 3).map(post => (
            <Link key={post.id} href={`/${locale}/blog/${post.slug}`}
              className="group bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all">
              <div className="relative h-48 overflow-hidden bg-gray-100">
                {post.cover_image && <Image src={post.cover_image} alt="" fill className="object-cover group-hover:scale-105 transition-transform duration-300" sizes="(max-width: 768px) 100vw, 400px" unoptimized={!isOptimizable(post.cover_image)} />}
                <span className="absolute top-3 left-3 bg-[#C9A84C] text-[#0A1628] text-xs font-bold px-3 py-1 rounded-full">{cat(post.category)}</span>
              </div>
              <div className="p-5">
                <h3 className="font-bold text-[#0A1628] font-heading text-base mb-2 line-clamp-2 leading-snug group-hover:text-[#A8893E] transition">
                  {(fr ? post.title_fr : post.title_en) || post.title_en}
                </h3>
                <p className="text-gray-600 text-sm line-clamp-2 mb-3">{(fr ? post.excerpt_fr : post.excerpt_en) || post.excerpt_en}</p>
                {post.published_at && (
                  <p className="flex items-center gap-1 text-xs text-gray-500">
                    <Calendar className="w-3 h-3" aria-hidden="true" />
                    <time dateTime={post.published_at}>{new Date(post.published_at).toLocaleDateString(locale)}</time>
                  </p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
