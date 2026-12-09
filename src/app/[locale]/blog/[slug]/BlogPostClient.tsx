import { useL } from '@/lib/i18n/useL';
import Image from 'next/image';
import Link from 'next/link';
import { Calendar, ArrowLeft, Clock } from 'lucide-react';
import type { BlogPostSummary } from '@/lib/cms/types';
import { catLabel } from '@/data/blog';
import { isOptimizable } from '@/lib/utils';

export default function BlogPostClient({ post, html, related, locale, academicYear, admissionsOpen }: {
  post: BlogPostSummary; html: string; related: BlogPostSummary[]; locale: string; academicYear: string; admissionsOpen: boolean;
}) {
  const fr = locale === 'fr';
  const L = useL();
  const title = (fr ? post.title_fr : post.title_en) || post.title_en;
  const excerpt = (fr ? post.excerpt_fr : post.excerpt_en) || post.excerpt_en;

  return (
    <>
      <section className="relative pt-16 lg:pt-20 bg-[#0A1628]">
        <div className="relative h-72 md:h-96 overflow-hidden">
          {post.cover_image && <Image src={post.cover_image} alt="" fill className="object-cover" priority sizes="100vw" unoptimized={!isOptimizable(post.cover_image)} />}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A1628] via-[#0A1628]/70 to-[#0A1628]/30" />
          <div className="relative h-full max-w-3xl mx-auto flex flex-col justify-end px-4 sm:px-6 pb-8">
            <span className="self-start bg-[#C9A84C] text-[#0A1628] text-xs font-bold px-3 py-1 rounded-full mb-3">{catLabel(post.category, fr)}</span>
            <h1 className="text-2xl md:text-4xl font-bold text-white font-heading leading-snug">{title}</h1>
          </div>
        </div>
      </section>

      <article className="py-12 sm:py-16 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <Link href={`/${locale}/blog`} className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-[#A8893E] transition mb-8">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> {L('Back to blog', 'Retour au blog')}
          </Link>
          <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500 mb-8 pb-6 border-b border-gray-100">
            {post.author_name && <span className="font-semibold text-[#0A1628]">{post.author_name}</span>}
            {post.published_at && (
              <span className="flex items-center gap-1"><Calendar className="w-4 h-4" aria-hidden="true" />
                <time dateTime={post.published_at}>{new Date(post.published_at).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' })}</time>
              </span>
            )}
            {post.read_time_minutes > 0 && <span className="flex items-center gap-1"><Clock className="w-4 h-4" aria-hidden="true" />{post.read_time_minutes} {L('min read', 'min de lecture')}</span>}
          </div>

          {excerpt && <p className="text-lg sm:text-xl font-semibold text-[#0A1628] mb-6 leading-relaxed">{excerpt}</p>}
          {html
            ? <div className="prose-cms" dangerouslySetInnerHTML={{ __html: html }} />
            : <p className="text-gray-600">{L('For more information, please contact us.', "Pour plus d'informations, veuillez nous contacter.")}</p>}

          {admissionsOpen && (
            <div className="mt-12 p-6 bg-gray-50 rounded-2xl border border-gray-100 flex flex-col sm:flex-row gap-4 items-center justify-between">
              <div>
                <p className="font-bold text-[#0A1628]">{L('Interested in ZTF University?', "Intéressé(e) par l'IU-ZTF ?")}</p>
                <p className="text-sm text-gray-600">{L('Apply now for the {academicYear} academic year', 'Postulez dès maintenant pour l\'année {academicYear}').replace('{academicYear}', String(academicYear))}</p>
              </div>
              <Link href={`/${locale}/admission/apply`} className="inline-flex items-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold px-6 py-3 rounded-xl hover:bg-[#E8C96A] transition text-sm flex-shrink-0">
                {L('Apply now', 'Postuler maintenant')}
              </Link>
            </div>
          )}
        </div>
      </article>

      {related.length > 0 && (
        <section className="py-12 bg-gray-50" aria-labelledby="related-heading">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <h2 id="related-heading" className="text-2xl font-bold text-[#0A1628] font-heading mb-6">{L('Related articles', 'Articles similaires')}</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map(p => (
                <Link key={p.id} href={`/${locale}/blog/${p.slug}`} className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition group">
                  <div className="relative h-40 bg-gray-100">
                    {p.cover_image && <Image src={p.cover_image} alt="" fill className="object-cover" sizes="(max-width: 640px) 100vw, 33vw" unoptimized={!isOptimizable(p.cover_image)} />}
                  </div>
                  <h3 className="p-4 font-bold text-[#0A1628] text-sm line-clamp-2 group-hover:text-[#A8893E]">{(fr ? p.title_fr : p.title_en) || p.title_en}</h3>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
