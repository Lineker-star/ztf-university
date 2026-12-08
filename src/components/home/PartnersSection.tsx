import Image from 'next/image';
import type { Partner } from '@/lib/cms/types';
import { isOptimizable } from '@/lib/utils';

/** Affiliations & partners — managed in Admin → Partners. */
export default function PartnersSection({ partners, locale }: { partners: Partner[]; locale: string }) {
  if (!partners.length) return null;
  const cls = 'flex items-center px-6 py-3 bg-white rounded-xl border border-gray-200 text-gray-600 font-semibold text-sm shadow-sm hover:border-[#C9A84C] hover:text-[#0A1628] transition min-h-[56px]';
  return (
    <section className="py-14 bg-gray-50 border-y border-gray-100" aria-labelledby="partners-heading">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 id="partners-heading" className="text-center text-sm text-gray-600 font-semibold uppercase tracking-widest mb-8 font-body">
          {locale === 'fr' ? 'Affiliations & partenaires' : 'Affiliations & Partners'}
        </h2>
        <ul className="flex flex-wrap justify-center gap-4 lg:gap-8 items-center">
          {partners.map(p => {
            const inner = p.logo_url
              ? <Image src={p.logo_url} alt={p.name} width={140} height={56} className="h-12 w-auto object-contain" unoptimized={!isOptimizable(p.logo_url)} />
              : <span>{p.name}</span>;
            return (
              <li key={p.id}>
                {p.website_url
                  ? <a href={p.website_url} target="_blank" rel="noopener noreferrer" className={cls} title={p.name}>{inner}</a>
                  : <div className={cls}>{inner}</div>}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
