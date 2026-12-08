import type { Metadata } from 'next';
import LegalPage from '@/components/shared/LegalPage';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? "Conditions d'utilisation | IU-ZTF" : 'Terms \& Conditions | ZTF University Institute', alternates: { canonical: `/${locale}/terms` } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <LegalPage kind="terms" locale={locale} />;
}
