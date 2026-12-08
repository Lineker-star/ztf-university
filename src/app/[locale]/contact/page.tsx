import type { Metadata } from 'next';
import ContactForm from './ContactForm';
import MapWrapper from './MapWrapper';
import CmsHero from '@/components/shared/CmsHero';
import SocialIcon from '@/components/shared/SocialIcon';
import { MapPin, Phone, Mail, Clock } from 'lucide-react';
import { getPhones, getSettings, getSocialLinks, t, whatsappHref } from '@/lib/cms';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'fr' ? 'Contact | IU-ZTF' : 'Contact Us | ZTF University Institute', alternates: { canonical: `/${locale}/contact` } };
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const [settings, social] = await Promise.all([getSettings(), getSocialLinks()]);
  const PHONES = getPhones(settings);
  const emails = [settings.email_main, settings.email_secondary].filter(Boolean);
  const whatsapp = whatsappHref(settings);
  const contactSocial = social.filter(s => s.show_on_contact && s.platform !== 'whatsapp');

  return (
    <>
      <CmsHero pageKey="contact" locale={locale} fallbackImage="/images/6.jpg"
        fallbackTitle={locale === 'fr' ? 'Contactez-nous' : 'Contact Us'}
        fallbackSubtitle={locale === 'fr' ? 'Nous serions ravis de vous entendre — équipe à Bertoua, Cameroun' : "We'd love to hear from you — our team is in Bertoua, Cameroon"} />

      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16">
            {/* Left: Form */}
            <div>
              <h2 className="text-2xl font-bold text-[#0A1628] font-heading mb-6">
                {locale === 'fr' ? 'Envoyer un Message' : 'Send Us a Message'}
              </h2>
              <ContactForm locale={locale} />
            </div>

            {/* Right: Info */}
            <div>
              <h2 className="text-2xl font-bold text-[#0A1628] font-heading mb-6">
                {locale === 'fr' ? 'Informations de Contact' : 'Contact Information'}
              </h2>

              <div className="space-y-5 mb-8">
                <div className="flex gap-4">
                  <div className="w-12 h-12 bg-[#C9A84C]/10 rounded-xl flex items-center justify-center flex-shrink-0">
                    <MapPin className="w-5 h-5 text-[#A8893E]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[#0A1628] text-sm">{locale === 'fr' ? 'Adresse' : 'Address'}</p>
                    <p className="text-gray-600 text-sm mt-0.5">{t(settings, 'address', locale)}</p>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="w-12 h-12 bg-[#C9A84C]/10 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Phone className="w-5 h-5 text-[#A8893E]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[#0A1628] text-sm">{locale === 'fr' ? 'Téléphone' : 'Phone'}</p>
                    <div className="mt-0.5 grid grid-cols-2 gap-x-4 gap-y-0.5">
                      {PHONES.map(p => (
                        <a key={p} href={`tel:${p.replace(/[\s()]/g, '')}`} className="text-gray-600 text-sm hover:text-[#C9A84C] transition">{p}</a>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="w-12 h-12 bg-[#C9A84C]/10 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Mail className="w-5 h-5 text-[#A8893E]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[#0A1628] text-sm">Email</p>
                    {emails.map(e => <a key={e} href={`mailto:${e}`} className="text-gray-600 text-sm hover:text-[#A8893E] transition block break-all">{e}</a>)}
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="w-12 h-12 bg-[#C9A84C]/10 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Clock className="w-5 h-5 text-[#A8893E]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-semibold text-[#0A1628] text-sm">{locale === 'fr' ? 'Horaires' : 'Office Hours'}</p>
                    <p className="text-gray-600 text-sm mt-0.5">
                      {t(settings, 'office_hours', locale)}
                    </p>
                  </div>
                </div>
              </div>

              {/* WhatsApp */}
              <div className="flex flex-wrap gap-3 mb-8">
                {whatsapp && (
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-3 bg-[#25D366] text-white font-bold px-6 py-3 rounded-xl hover:bg-[#1ebe5a] transition">
                    <SocialIcon platform="whatsapp" className="w-5 h-5" />
                    {locale === 'fr' ? 'Nous écrire sur WhatsApp' : 'WhatsApp Us'}
                  </a>
                )}
                {contactSocial.map(s => (
                  <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label}
                    className="w-12 h-12 rounded-xl bg-[#0A1628] text-white flex items-center justify-center hover:bg-[#C9A84C] hover:text-[#0A1628] transition">
                    <SocialIcon platform={s.platform} className="w-5 h-5" />
                  </a>
                ))}
              </div>

              {/* Interactive Leaflet Map */}
              <div className="rounded-2xl overflow-hidden h-72 border border-gray-200 shadow-sm">
                <MapWrapper />
              </div>

              {/* Directions */}
              <div className="mt-6 bg-gray-50 rounded-2xl p-5 border border-gray-100">
                <h3 className="font-bold text-[#0A1628] font-heading mb-2">
                  {locale === 'fr' ? 'Comment Nous Rejoindre' : 'How to Reach Us'}
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  {locale === 'fr'
                    ? 'L\'Institut Universitaire ZTF est situé dans le quartier Koumé de Bertoua, Région de l\'Est, Cameroun. Depuis Yaoundé, prendre l\'axe national vers l\'est en direction de Bertoua (environ 350 km).'
                    : 'ZTF University Institute is located in the Koumé district of Bertoua, East Region, Cameroon. From Yaoundé, take the national highway east toward Bertoua (approx. 350 km).'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
