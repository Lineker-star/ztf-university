import type { Metadata } from 'next';
import Link from 'next/link';
import { ExternalLink, Images } from 'lucide-react';
import CmsHero from '@/components/shared/CmsHero';
import SocialIcon, { SOCIAL_COLORS } from '@/components/shared/SocialIcon';
import { getMediaVideos, getSettings, getSocialLinks } from '@/lib/cms';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? 'Médias | IU-ZTF' : 'Media Hub | ZTF University Institute', alternates: { canonical: `/${locale}/media` } };
}

export default async function MediaPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const fr = locale === 'fr';
  const [settings, social] = await Promise.all([getSettings(), getSocialLinks()]);
  const videos = getMediaVideos(settings);
  const youtube = social.find(s => s.platform === 'youtube');

  return (
    <>
      <CmsHero pageKey="media" locale={locale} fallbackImage="/images/5.jpg"
        fallbackTitle={fr ? 'Centre médias IU-ZTF' : 'ZTF University Media Hub'}
        fallbackSubtitle={fr ? "Vidéos, réseaux sociaux et actualités de l'IU-ZTF" : 'Videos, social media and updates from ZTF University Institute'} />

      {videos.length > 0 && (
        <section className="py-16 bg-white" aria-labelledby="videos-heading">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 mb-8">
              <span className="w-10 h-10 bg-red-600 rounded-xl flex items-center justify-center text-white"><SocialIcon platform="youtube" className="w-6 h-6" /></span>
              <h2 id="videos-heading" className="text-2xl font-bold text-[#0A1628] font-heading">{fr ? 'Nos vidéos' : 'Our Videos'}</h2>
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              {videos.map(v => (
                <figure key={v.id} className="bg-gray-50 rounded-2xl overflow-hidden shadow-sm">
                  <div className="relative aspect-video bg-[#0A1628]">
                    <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}`} title={fr ? v.title_fr : v.title_en} loading="lazy"
                      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen
                      className="absolute inset-0 w-full h-full" />
                  </div>
                  <figcaption className="p-4 font-semibold text-[#0A1628] text-sm">{fr ? v.title_fr : v.title_en}</figcaption>
                </figure>
              ))}
            </div>
            {youtube && (
              <div className="text-center mt-8">
                <a href={youtube.url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 bg-red-600 text-white font-bold px-8 py-3 rounded-xl hover:bg-red-700 transition">
                  <SocialIcon platform="youtube" className="w-5 h-5" /> {fr ? "S'abonner sur YouTube" : 'Subscribe on YouTube'}
                </a>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="py-16 bg-[#0A1628]" aria-labelledby="social-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 id="social-heading" className="text-2xl font-bold text-white font-heading mb-3 text-center">{fr ? 'Nos réseaux sociaux' : 'Follow Us'}</h2>
          <p className="text-gray-300 text-center mb-8">{fr ? 'Restez informé de la vie à l’IU-ZTF.' : 'Stay up to date with life at ZTF University Institute.'}</p>
          {social.length ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {social.map(s => (
                <li key={s.id}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-4 bg-white/10 hover:bg-white/20 border border-white/20 rounded-2xl p-5 transition h-full">
                    <span className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-white" style={{ backgroundColor: SOCIAL_COLORS[s.platform] || '#C9A84C' }}>
                      <SocialIcon platform={s.platform} className="w-6 h-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-white font-bold">{s.label}</span>
                      {s.handle && <span className="block text-gray-300 text-xs truncate">{s.handle}</span>}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="text-center text-gray-400">{fr ? 'Bientôt disponible.' : 'Coming soon.'}</p>}
        </div>
      </section>

      <section className="py-12 bg-gray-50">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <Images className="w-10 h-10 text-[#A8893E] mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-xl font-bold text-[#0A1628] font-heading mb-4">{fr ? 'Voir notre galerie complète' : 'View Our Full Gallery'}</h2>
          <Link href={`/${locale}/gallery`} className="inline-flex items-center gap-2 bg-[#0A1628] text-white font-bold px-8 py-3 rounded-xl hover:bg-[#C9A84C] hover:text-[#0A1628] transition">
            {fr ? 'Voir la galerie' : 'View gallery'} <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
