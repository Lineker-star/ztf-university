'use client';
import { useL } from '@/lib/i18n/useL';
import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Calendar, ArrowRight, Search } from 'lucide-react';
import type { BlogPostSummary } from '@/lib/cms/types';
import { catLabel } from '@/data/blog';
import { isOptimizable } from '@/lib/utils';


export default function BlogPageClient({ locale, posts }: { locale: string; posts: BlogPostSummary[] }) {
  const fr = locale === 'fr';
  const L = useL();
  const [active, setActive] = useState('all');
  const [query, setQuery] = useState('');
  const title = (p: BlogPostSummary) => (fr ? p.title_fr : p.title_en) || p.title_en;
  const excerpt = (p: BlogPostSummary) => (fr ? p.excerpt_fr : p.excerpt_en) || p.excerpt_en;
  const date = (p: BlogPostSummary) => p.published_at ? new Date(p.published_at).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' }) : '';

  const featured = posts.find(p => p.is_featured) || posts[0];
  const categories = useMemo(() => ['all', ...Array.from(new Set(posts.map(p => p.category).filter(Boolean)))], [posts]);
  const filtered = posts.filter(p =>
    (active === 'all' || p.category === active) &&
    (!query || `${title(p)} ${excerpt(p)}`.toLowerCase().includes(query.toLowerCase())));

  if (!posts.length) {
    return <section className="py-24 text-center text-gray-500">{L('No articles published yet.', 'Aucun article publié pour le moment.')}</section>;
  }

  return (
    <section className="py-12 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {featured && active === 'all' && !query && (
          <div className="mb-12">
            <span className="inline-block bg-[#C9A84C] text-[#0A1628] text-xs font-bold px-3 py-1 rounded-full mb-4 uppercase">{L('Featured', 'À la une')}</span>
            <Link href={`/${locale}/blog/${featured.slug}`} className="bg-white rounded-3xl overflow-hidden shadow-lg hover:shadow-xl transition group grid md:grid-cols-2">
              <div className="relative h-56 md:h-auto md:min-h-[320px] bg-gray-100">
                {featured.cover_image && <Image src={featured.cover_image} alt="" fill className="object-cover group-hover:scale-105 transition-transform duration-500" sizes="(max-width: 768px) 100vw, 50vw" unoptimized={!isOptimizable(featured.cover_image)} />}
              </div>
              <div className="p-6 sm:p-8 flex flex-col justify-center">
                <span className="self-start bg-[#C9A84C]/10 text-[#8a6f2e] text-xs font-bold px-3 py-1 rounded-full mb-3">{catLabel(featured.category, fr)}</span>
                <h2 className="text-xl md:text-2xl font-bold text-[#0A1628] font-heading mb-3 group-hover:text-[#A8893E] transition leading-snug">{title(featured)}</h2>
                <p className="text-gray-600 text-sm mb-4 line-clamp-3">{excerpt(featured)}</p>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" /><span>{date(featured)}</span>
                  {featured.read_time_minutes > 0 && <><span aria-hidden="true">·</span><span>{featured.read_time_minutes} {L('min read', 'min de lecture')}</span></>}
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-[#A8893E] font-bold text-sm">{L('Read more', 'Lire la suite')} <ArrowRight className="w-4 h-4" aria-hidden="true" /></span>
              </div>
            </Link>
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-4 md:items-center justify-between mb-8">
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0" role="group" aria-label={L('Categories', 'Catégories')}>
            {categories.map(key => (
              <button key={key} type="button" onClick={() => setActive(key)} aria-pressed={active === key}
                className={`flex-shrink-0 px-4 py-2 rounded-xl text-sm font-semibold transition ${active === key ? 'bg-[#0A1628] text-white' : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'}`}>
                {key === 'all' ? (L('All', 'Tout')) : catLabel(key, fr)}
              </button>
            ))}
          </div>
          <label className="relative md:w-72">
            <span className="sr-only">{L('Search articles', 'Rechercher un article')}</span>
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={L('Search…', 'Rechercher…')}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:border-[#C9A84C] outline-none" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(post => (
            <Link key={post.id} href={`/${locale}/blog/${post.slug}`}
              className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all group flex flex-col">
              <div className="relative h-48 overflow-hidden bg-gray-100">
                {post.cover_image && <Image src={post.cover_image} alt="" fill className="object-cover group-hover:scale-105 transition-transform duration-300" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" unoptimized={!isOptimizable(post.cover_image)} />}
                <span className="absolute top-3 left-3 bg-[#C9A84C] text-[#0A1628] text-xs font-bold px-2 py-0.5 rounded-full">{catLabel(post.category, fr)}</span>
              </div>
              <div className="p-5 flex flex-col flex-1">
                <h3 className="font-bold text-[#0A1628] font-heading text-base mb-2 line-clamp-2 group-hover:text-[#A8893E] transition leading-snug">{title(post)}</h3>
                <p className="text-gray-600 text-sm line-clamp-2 mb-3 flex-1">{excerpt(post)}</p>
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <span className="flex items-center gap-1"><Calendar className="w-3 h-3" aria-hidden="true" />{date(post)}</span>
                  <span className="flex items-center gap-1 text-[#A8893E] font-semibold">{L('Read', 'Lire')} <ArrowRight className="w-3 h-3" aria-hidden="true" /></span>
                </div>
              </div>
            </Link>
          ))}
        </div>
        {filtered.length === 0 && <p className="text-center py-16 text-gray-500">{L('No articles found.', 'Aucun article trouvé.')}</p>}
      </div>
    </section>
  );
}
