import type { Metadata } from 'next';
import LegalPage from '@/components/shared/LegalPage';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? "Politique de confidentialité | IU-ZTF" : 'Privacy Policy | ZTF University Institute', alternates: { canonical: `/${locale}/privacy` } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <LegalPage kind="privacy" locale={locale} />;
}
