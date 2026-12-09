import { getL } from '@/lib/i18n/getL';
import type { Metadata } from 'next';
import GalleryClient from './GalleryClient';
import { DEFAULT_GALLERY } from '@/data/gallery';
import CmsHero from '@/components/shared/CmsHero';
import { getGallery } from '@/lib/cms';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? 'Galerie | IU-ZTF' : 'Gallery | ZTF University Institute', alternates: { canonical: `/${locale}/gallery` } };
}

export default async function GalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const fr = locale === 'fr';
  const L = await getL(locale);
  const rows = await getGallery();
  const images = rows && rows.length
    ? rows.map(r => ({ src: r.image_url, category: r.category, title_en: r.title_en, title_fr: r.title_fr, desc_en: r.description_en, desc_fr: r.description_fr }))
    : DEFAULT_GALLERY;

  return (
    <>
      <CmsHero pageKey="gallery" locale={locale} fallbackImage="/images/5.jpg"
        fallbackTitle={L('Media Gallery', 'Galerie médias')}
        fallbackSubtitle={L('Capturing the spirit of ZTF University Institute', "L'esprit de l'Institut Universitaire ZTF en images")} />
      <section className="py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <GalleryClient images={images} />
        </div>
      </section>
    </>
  );
}
