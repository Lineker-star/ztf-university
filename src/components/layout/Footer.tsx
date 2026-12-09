import { useL } from '@/lib/i18n/useL';
import Link from 'next/link';
import Image from 'next/image';
import { useTranslations, useLocale } from 'next-intl';
import { MapPin, Phone, Mail, Clock } from 'lucide-react';
import SocialIcon from '@/components/shared/SocialIcon';
import AdBanner from '@/components/publicity/AdBanner';
import type { Ad, SocialLink } from '@/lib/cms/types';
import type { Brand, NavInstitute } from './Navbar';
import { isOptimizable } from '@/lib/utils';

export interface FooterContact { phones: string[]; emails: string[]; address: string; hours: string; whatsapp: string }

export default function Footer({ brand, contact, social, institutes, footerAds, copyright }: {
  brand: Brand; contact: FooterContact; social: SocialLink[]; institutes: NavInstitute[]; footerAds: Ad[]; copyright?: string;
}) {
  const t = useTranslations('footer');
  const nav = useTranslations('nav');
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();
  const base = `/${locale}`;
  const year = new Date().getFullYear();
  const rights = copyright?.trim()
    ? copyright.replace(/\{year\}/g, String(year))
    : `© ${year} ${brand.name}. ${L('All rights reserved.', 'Tous droits réservés.')}`;

  return (
    <footer className="bg-[#0A1628] text-white" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">{L('Footer', 'Pied de page')}</h2>
      {footerAds.length > 0 && <AdBanner ads={footerAds} locale={locale} className="border-b border-white/10" />}
      <div className="hidden lg:block max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <Image src={brand.logo} alt="" width={48} height={48} className="object-contain w-12 h-12" unoptimized={!isOptimizable(brand.logo)} />
              <div>
                <div className="font-bold text-lg font-heading leading-tight">{brand.name}</div>
                <div className="text-[#C9A84C] text-xs">{brand.tagline || t('tagline')}</div>
              </div>
            </div>
            <p className="text-gray-400 text-sm leading-relaxed">{brand.description || t('description')}</p>
            {social.length > 0 && (
              <div className="mt-5">
                <p className="text-xs uppercase tracking-wider text-gray-500 mb-2">{t('follow_us')}</p>
                <ul className="flex flex-wrap gap-2">
                  {social.map(s => (
                    <li key={s.id}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label || s.platform} title={s.label || s.platform}
                        className="w-10 h-10 bg-white/10 rounded-lg flex items-center justify-center hover:bg-[#C9A84C] hover:text-[#0A1628] transition">
                        <SocialIcon platform={s.platform} />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <nav aria-labelledby="footer-links">
            <h3 id="footer-links" className="font-bold text-[#C9A84C] mb-4 font-heading">{t('quick_links')}</h3>
            <ul className="space-y-2">
              {[
                { href: `${base}/about`, label: nav('about') },
                { href: `${base}/schools`, label: nav('schools') },
                { href: `${base}/schools/programs`, label: nav('programs') },
                { href: `${base}/faculty`, label: nav('faculty') },
                { href: `${base}/research`, label: nav('research') },
                { href: `${base}/careers`, label: L('Careers', 'Carrières') },
                { href: `${base}/admission`, label: nav('admission') },
                { href: `${base}/gallery`, label: nav('gallery') },
                { href: `${base}/blog`, label: nav('blog') },
                { href: `${base}/contact`, label: nav('contact') },
              ].map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="text-gray-400 hover:text-[#C9A84C] transition text-sm">{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-labelledby="footer-institutes">
            <h3 id="footer-institutes" className="font-bold text-[#C9A84C] mb-4 font-heading">{L('Our Institutes', 'Nos instituts')}</h3>
            <ul className="space-y-2.5 text-sm text-gray-400">
              {institutes.map(i => (
                <li key={i.key}>
                  <Link href={`${base}/schools#${i.key}`} className="hover:text-[#C9A84C] transition">
                    <span className="font-semibold text-gray-300">{i.code}</span>
                    <span className="block text-xs text-gray-500">{i.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h3 className="font-bold text-[#C9A84C] mb-4 font-heading">{t('contact_info')}</h3>
            <ul className="space-y-3 text-sm text-gray-400">
              {contact.address && (
                <li className="flex gap-3"><MapPin className="w-4 h-4 text-[#C9A84C] flex-shrink-0 mt-0.5" aria-hidden="true" /><span>{contact.address}</span></li>
              )}
              {contact.phones.length > 0 && (
                <li className="flex gap-3">
                  <Phone className="w-4 h-4 text-[#C9A84C] flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    {contact.phones.map(p => <a key={p} href={`tel:${p.replace(/[^\d+]/g, '')}`} className="block hover:text-[#C9A84C]">{p}</a>)}
                  </div>
                </li>
              )}
              {contact.emails.length > 0 && (
                <li className="flex gap-3">
                  <Mail className="w-4 h-4 text-[#C9A84C] flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5 min-w-0">
                    {contact.emails.map(e => <a key={e} href={`mailto:${e}`} className="block hover:text-[#C9A84C] break-all">{e}</a>)}
                  </div>
                </li>
              )}
              {contact.hours && (
                <li className="flex gap-3"><Clock className="w-4 h-4 text-[#C9A84C] flex-shrink-0 mt-0.5" aria-hidden="true" /><span>{contact.hours}</span></li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
          <p className="text-gray-500 text-sm">{rights}</p>
          <div className="flex gap-6">
            <Link href={`${base}/privacy`} className="text-gray-500 hover:text-[#C9A84C] transition text-sm">{t('privacy')}</Link>
            <Link href={`${base}/terms`} className="text-gray-500 hover:text-[#C9A84C] transition text-sm">{t('terms')}</Link>
          </div>
        </div>
      </div>

      {/* Phones & tablets: slim app-style footer (full details live in the Menu sheet and Contact page). */}
      <div className="lg:hidden px-5 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] text-center">
        <div className="flex items-center justify-center gap-2 mb-3">
          <Image src={brand.logo} alt="" width={28} height={28} className="w-7 h-7 object-contain" unoptimized={!isOptimizable(brand.logo)} />
          <span className="text-sm font-semibold text-white">{brand.short || brand.name}</span>
        </div>
        <p className="text-gray-500 text-xs">{rights}</p>
        <div className="flex justify-center gap-5 mt-2">
          <Link href={`${base}/privacy`} className="text-gray-400 text-xs py-1">{t('privacy')}</Link>
          <Link href={`${base}/terms`} className="text-gray-400 text-xs py-1">{t('terms')}</Link>
        </div>
      </div>
    </footer>
  );
}
