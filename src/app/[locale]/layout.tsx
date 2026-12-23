import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FloatingActions from '@/components/shared/FloatingActions';
import AnnouncementBar from '@/components/publicity/AnnouncementBar';
import PopupAd from '@/components/publicity/PopupAd';
import AutoTranslate from '@/components/shared/AutoTranslate';
import MobileAppBar from '@/components/layout/MobileAppBar';
import AppShell from '@/components/app/AppShell';
import '../globals.css';
import { locales } from '@/lib/i18n/request';
import { adsFor, getAcademicStructure, getAds, getPhones, getSettings, getSocialLinks, t, whatsappHref } from '@/lib/cms';

export const revalidate = 60;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://ztf-university.vercel.app';

export const viewport: Viewport = {
  themeColor: '#0A1628',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!locales.includes(locale as 'en')) notFound();
  const s = await getSettings();
  const title = t(s, 'meta_title', locale);
  const description = t(s, 'meta_description', locale);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s` },
    description,
    applicationName: t(s, 'site_name', locale),
    alternates: {
      canonical: `/${locale}`,
      languages: Object.fromEntries(locales.map(l => [l, `/${l}`])),
    },
    openGraph: {
      type: 'website',
      siteName: t(s, 'site_name', locale),
      title,
      description,
      locale,
      images: s.og_image_url ? [{ url: s.og_image_url }] : undefined,
    },
    twitter: { card: 'summary_large_image', title, description },
    // Favicon = the university seal (generated from /images/logo.png). Admin may override via Site Settings → favicon_url.
    icons: {
      icon: s.favicon_url
        ? [{ url: s.favicon_url }]
        : [
            { url: '/favicon.ico?v=2', sizes: '48x48' },
            { url: '/favicon.png?v=2', type: 'image/png', sizes: '48x48' },
            { url: '/icon-192.png?v=2', type: 'image/png', sizes: '192x192' },
          ],
      apple: [{ url: '/apple-touch-icon.png?v=2', sizes: '180x180' }],
      shortcut: s.favicon_url || '/favicon.ico?v=2',
    },
    manifest: '/site.webmanifest',
    appleWebApp: { capable: true, title: 'ZTF University', statusBarStyle: 'black-translucent' },
    formatDetection: { telephone: false },
  };
}

export function generateStaticParams() {
  return locales.map(locale => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!locales.includes(locale as 'en')) notFound();
  setRequestLocale(locale);

  const [messages, settings, social, ads, academic, nav] = await Promise.all([
    getMessages(), getSettings(), getSocialLinks(), getAds(), getAcademicStructure(), getTranslations('nav'),
  ]);
  const isRTL = locale === 'ar';
  const fr = locale === 'fr';

  const institutes = academic.institutes.map(i => ({
    key: i.code_en.toLowerCase(), code: fr ? i.code_fr : i.code_en, name: fr ? i.name_fr : i.name_en, kind: i.kind,
  }));
  const brand = {
    name: t(settings, 'site_name', locale),
    short: t(settings, 'site_short', locale),
    tagline: t(settings, 'site_tagline', locale),
    description: t(settings, 'site_description', locale),
    logo: settings.logo_url || '/images/logo.png',
  };
  const contact = {
    phones: getPhones(settings),
    emails: [settings.email_main, settings.email_secondary].filter(Boolean),
    address: t(settings, 'address', locale),
    hours: t(settings, 'office_hours', locale),
    whatsapp: whatsappHref(settings),
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollegeOrUniversity',
    name: brand.name,
    alternateName: t(settings, 'site_name', locale === 'fr' ? 'en' : 'fr'),
    url: SITE_URL,
    logo: `${SITE_URL}${brand.logo.startsWith('/') ? brand.logo : ''}`,
    email: contact.emails[0],
    telephone: contact.phones[0],
    address: { '@type': 'PostalAddress', streetAddress: contact.address, addressLocality: 'Bertoua', addressCountry: 'CM' },
    sameAs: social.map(s => s.url),
  };

  return (
    <html lang={locale} dir={isRTL ? 'rtl' : 'ltr'}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=Inter:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        {(locale === 'ar' || locale === 'zh' || locale === 'ko') && (
          <link
            href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600&family=Noto+Sans+SC:wght@400;700&family=Noto+Sans+KR:wght@400;700&display=swap"
            rel="stylesheet"
          />
        )}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      </head>
      <body>
        <a href="#main-content" className="skip-link" translate="no">{nav('skip')}</a>
        <NextIntlClientProvider messages={messages} locale={locale}>
          <AppShell config={{
            // The APK is built by GitHub Actions; 'none' in the admin hides the download.
            apkUrl: settings.android_apk_url === 'none' ? '' : settings.android_apk_url || '/download/ztf-university.apk',
            installEnabled: settings.app_install_enabled !== 'false',
            siteUrl: SITE_URL.includes('vercel.app') ? 'https://www.ztfuniversity.com' : SITE_URL,
          }}>
          <div className="fixed top-0 inset-x-0 z-50 bg-[#0A1628] pt-[env(safe-area-inset-top)]">
            <AnnouncementBar ads={adsFor(ads, 'announcement_bar')} locale={locale} />
            <Navbar
              brand={brand}
              institutes={institutes}
              social={social.filter(s => s.show_in_header)}
              admissionsOpen={settings.admissions_open !== 'false'}
            />
          </div>
          <main id="main-content" tabIndex={-1} className="min-h-screen outline-none" style={{ paddingTop: 'calc(var(--announce-h, 0px) + env(safe-area-inset-top))' }}>{children}</main>
          <Footer
            brand={brand}
            contact={contact}
            social={social.filter(s => s.show_in_footer)}
            institutes={institutes}
            footerAds={adsFor(ads, 'footer')}
            copyright={settings.copyright_text}
          />
          <MobileAppBar
            institutes={institutes}
            social={social.filter(s => s.show_in_footer || s.show_in_header)}
            admissionsOpen={settings.admissions_open !== 'false'}
            contact={{ phone: contact.phones[0], email: contact.emails[0], whatsapp: contact.whatsapp }}
          />
          <FloatingActions whatsapp={contact.whatsapp} social={social.filter(s => s.show_floating && s.platform !== 'whatsapp')} />
          <PopupAd ads={adsFor(ads, 'popup')} locale={locale} />
          <AutoTranslate locale={locale} enabled={settings.translate_widget === 'true'} />
          </AppShell>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
