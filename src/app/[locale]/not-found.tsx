import Link from 'next/link';
import { getLocale } from 'next-intl/server';
import { Search } from 'lucide-react';

export default async function LocaleNotFound() {
  const locale = await getLocale().catch(() => 'en');
  const fr = locale === 'fr';
  return (
    <section className="min-h-[70vh] bg-[#0A1628] flex flex-col items-center justify-center text-center px-6 pt-28 pb-16">
      <Search className="w-14 h-14 text-[#C9A84C] mb-6" aria-hidden="true" />
      <h1 className="text-6xl sm:text-7xl font-bold text-[#C9A84C] font-heading mb-3">404</h1>
      <h2 className="text-2xl font-bold text-white font-heading mb-3">{fr ? 'Page introuvable' : 'Page not found'}</h2>
      <p className="text-gray-300 mb-8 max-w-md">{fr ? "La page que vous recherchez n'existe pas ou a été déplacée." : 'The page you are looking for does not exist or has been moved.'}</p>
      <div className="flex flex-col sm:flex-row gap-4">
        <Link href={`/${locale}`} className="bg-[#C9A84C] text-[#0A1628] font-bold px-8 py-3 rounded-xl hover:bg-[#E8C96A] transition">{fr ? "Retour à l'accueil" : 'Go home'}</Link>
        <Link href={`/${locale}/schools/programs`} className="border border-white/30 text-white font-bold px-8 py-3 rounded-xl hover:bg-white/10 transition">{fr ? 'Voir les programmes' : 'Browse programmes'}</Link>
        <Link href={`/${locale}/contact`} className="border border-white/30 text-white font-bold px-8 py-3 rounded-xl hover:bg-white/10 transition">{fr ? 'Nous contacter' : 'Contact us'}</Link>
      </div>
    </section>
  );
}
