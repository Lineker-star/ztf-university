'use client';
import { useL } from '@/lib/i18n/useL';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocale } from 'next-intl';
import QRCode from 'react-qr-code';
import { Download, Smartphone, Share, PlusSquare, MoreVertical, X, CheckCircle2, RefreshCw, Zap, WifiOff } from 'lucide-react';
import { promptInstall, useAppConfig, useInstallState } from './install';

type Variant = 'header' | 'banner' | 'tile' | 'inline';

/** "Get the app" entry point. Opens a sheet with the right instructions for the visitor's device. */
export default function InstallAppButton({ variant = 'header', className = '' }: { variant?: Variant; className?: string }) {
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();
  const st = useInstallState();
  const { apkUrl, installEnabled, siteUrl } = useAppConfig();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  // Deep link from the QR code: /en?install=1 opens the sheet.
  useEffect(() => {
    if (variant !== 'banner') return;
    if (new URLSearchParams(window.location.search).get('install') === '1') {
      const t = setTimeout(() => setOpen(true), 400);
      return () => clearTimeout(t);
    }
  }, [variant]);

  if (!installEnabled || st.standalone) return null;
  const f = L;
  const qrUrl = `${siteUrl || ''}/${locale}?install=1`;

  const install = async () => {
    if (st.canPrompt) { const ok = await promptInstall(); if (ok) setDone(true); return; }
    setOpen(true);
  };
  const openSheet = () => setOpen(true);

  const benefits = (
    <ul className="grid grid-cols-3 gap-2 text-center">
      {[
        { Icon: Zap, t: f('Opens instantly', 'Ouverture instantanée') },
        { Icon: RefreshCw, t: f('Always up to date', 'Toujours à jour') },
        { Icon: WifiOff, t: f('Works on weak networks', 'Réseau faible OK') },
      ].map(({ Icon, t }) => (
        <li key={t} className="bg-white/10 rounded-xl p-2">
          <Icon className="w-4 h-4 mx-auto mb-1 text-[#C9A84C]" aria-hidden="true" />
          <span className="text-[11px] leading-tight block">{t}</span>
        </li>
      ))}
    </ul>
  );

  const sheet = open && createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={f('Install the ZTF University app', 'Installer l’application ZTF University')} translate="no">
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/55" />
      <div className="absolute inset-x-0 bottom-0 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-[440px] bg-[#0A1628] text-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] motion-safe:animate-[sheetUp_.22s_ease-out]">
        <div className="flex items-start gap-3 mb-4">
          <img src="/icon-192.png" alt="" width={56} height={56} className="w-14 h-14 rounded-2xl bg-white p-1 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <h2 className="font-bold text-lg font-heading leading-tight">ZTF University</h2>
            <p className="text-sm text-gray-300">{f('Free app · Android, iPhone & computer', 'Application gratuite · Android, iPhone & ordinateur')}</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="p-2 -m-1 rounded-full hover:bg-white/10" aria-label={f('Close', 'Fermer')}><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>
        {benefits}

        <div className="mt-4 space-y-3">
          {done || st.installed ? (
            <p className="flex items-center gap-2 bg-green-500/15 text-green-200 rounded-xl p-3 text-sm"><CheckCircle2 className="w-5 h-5" aria-hidden="true" />{f('Installed! Find “ZTF University” on your home screen.', 'Installée ! Retrouvez « ZTF University » sur votre écran d’accueil.')}</p>
          ) : st.canPrompt ? (
            <button type="button" onClick={install} className="w-full inline-flex items-center justify-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold py-3.5 rounded-xl hover:bg-[#E8C96A] active:scale-[.98] transition">
              <Download className="w-5 h-5" aria-hidden="true" />{f('Install the app', 'Installer l’application')}
            </button>
          ) : st.platform === 'ios' ? (
            <ol className="space-y-2 text-sm">
              <li className="flex items-center gap-3 bg-white/5 rounded-xl p-3"><span className="w-7 h-7 rounded-full bg-[#C9A84C] text-[#0A1628] font-bold flex items-center justify-center flex-shrink-0">1</span>{f('In Safari, tap', 'Dans Safari, touchez')} <Share className="w-5 h-5 text-[#C9A84C]" aria-label={f('Share', 'Partager')} /></li>
              <li className="flex items-center gap-3 bg-white/5 rounded-xl p-3"><span className="w-7 h-7 rounded-full bg-[#C9A84C] text-[#0A1628] font-bold flex items-center justify-center flex-shrink-0">2</span>{f('Choose “Add to Home Screen”', 'Choisissez « Sur l’écran d’accueil »')} <PlusSquare className="w-5 h-5 text-[#C9A84C]" aria-hidden="true" /></li>
              <li className="flex items-center gap-3 bg-white/5 rounded-xl p-3"><span className="w-7 h-7 rounded-full bg-[#C9A84C] text-[#0A1628] font-bold flex items-center justify-center flex-shrink-0">3</span>{f('Tap “Add” — done!', 'Touchez « Ajouter » — c’est fait !')}</li>
            </ol>
          ) : st.platform === 'android' ? (
            <ol className="space-y-2 text-sm">
              <li className="flex items-center gap-3 bg-white/5 rounded-xl p-3"><span className="w-7 h-7 rounded-full bg-[#C9A84C] text-[#0A1628] font-bold flex items-center justify-center flex-shrink-0">1</span>{f('Open this site in Chrome and tap', 'Ouvrez ce site dans Chrome et touchez')} <MoreVertical className="w-5 h-5 text-[#C9A84C]" aria-label="menu" /></li>
              <li className="flex items-center gap-3 bg-white/5 rounded-xl p-3"><span className="w-7 h-7 rounded-full bg-[#C9A84C] text-[#0A1628] font-bold flex items-center justify-center flex-shrink-0">2</span>{f('Choose “Install app” or “Add to Home screen”', 'Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil »')}</li>
            </ol>
          ) : (
            <div className="flex gap-4 items-center bg-white rounded-2xl p-3">
              <div className="bg-white p-1 flex-shrink-0"><QRCode value={qrUrl} size={112} fgColor="#0A1628" title={f('QR code to open the app on your phone', 'QR code pour ouvrir l’application sur votre téléphone')} /></div>
              <p className="text-sm text-[#0A1628]"><strong>{f('Scan with your phone', 'Scannez avec votre téléphone')}</strong><br />{f('to install the app on Android or iPhone.', 'pour installer l’application sur Android ou iPhone.')}</p>
            </div>
          )}
          {apkUrl && st.platform !== 'ios' && (
            <a href={apkUrl} download className="w-full inline-flex items-center justify-center gap-2 border border-[#C9A84C] text-[#C9A84C] font-semibold py-3 rounded-xl hover:bg-[#C9A84C]/10 transition text-sm">
              <Smartphone className="w-4 h-4" aria-hidden="true" />{f('Download the Android app (.apk)', 'Télécharger l’application Android (.apk)')}
            </a>
          )}
        </div>
        <p className="text-[11px] text-gray-400 mt-3 text-center">{f('Updates install automatically — you never need to reinstall.', 'Les mises à jour sont automatiques — aucune réinstallation nécessaire.')}</p>
      </div>
    </div>,
    document.body,
  );

  if (variant === 'header') {
    return (
      <>
        <button type="button" onClick={st.canPrompt ? install : openSheet}
          className={`inline-flex items-center gap-1.5 rounded-full border border-[#C9A84C]/60 text-[#C9A84C] hover:bg-[#C9A84C] hover:text-[#0A1628] transition text-xs font-bold px-2.5 py-1.5 ${className}`}
          aria-label={f('Get the ZTF University app', 'Obtenir l’application ZTF University')}>
          <Download className="w-4 h-4" aria-hidden="true" /><span>{f('App', 'Appli')}</span>
        </button>
        {sheet}
      </>
    );
  }

  if (variant === 'tile' || variant === 'inline') {
    return (
      <>
        <button type="button" onClick={st.canPrompt ? install : openSheet}
          className={variant === 'tile'
            ? `w-full bg-[#0A1628] text-white rounded-2xl p-4 flex items-center gap-3 text-start active:scale-[.98] transition ${className}`
            : `inline-flex items-center justify-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold px-5 py-3 rounded-xl hover:bg-[#E8C96A] transition ${className}`}>
          {variant === 'tile' ? (
            <>
              <span className="w-11 h-11 rounded-xl bg-[#C9A84C] text-[#0A1628] flex items-center justify-center flex-shrink-0"><Download className="w-5 h-5" aria-hidden="true" /></span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold">{f('Install the ZTF app', 'Installer l’appli ZTF')}</span>
                <span className="block text-xs text-gray-300">{f('Free · updates automatically', 'Gratuite · mises à jour automatiques')}</span>
              </span>
            </>
          ) : (<><Download className="w-5 h-5" aria-hidden="true" />{f('Get the app', 'Obtenir l’appli')}</>)}
        </button>
        {sheet}
      </>
    );
  }

  // Banner for the home page
  return (
    <section aria-label={f('Mobile app', 'Application mobile')} className={`px-4 sm:px-6 lg:px-8 ${className}`}>
      <div className="max-w-6xl mx-auto bg-gradient-to-br from-[#0A1628] to-[#13284a] text-white rounded-3xl p-5 sm:p-8 flex flex-col md:flex-row items-center gap-5 md:gap-8 shadow-xl border border-[#C9A84C]/30">
        <img src="/icon-192.png" alt="" width={80} height={80} className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-white p-1.5 flex-shrink-0 hidden sm:block" />
        <div className="flex-1 text-center md:text-start">
          <p className="text-[#C9A84C] text-xs font-bold uppercase tracking-wider mb-1">{f('New · Mobile app', 'Nouveau · Application mobile')}</p>
          <h2 className="text-xl sm:text-2xl font-bold font-heading mb-1">{f('ZTF University in your pocket', 'ZTF University dans votre poche')}</h2>
          <p className="text-gray-300 text-sm max-w-xl">{f('Programmes, fees, admission, news and the AI assistant — one tap away. Free, light, and always up to date.', 'Filières, frais, admission, actualités et assistant IA — à portée de main. Gratuite, légère et toujours à jour.')}</p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3 flex-shrink-0">
          <button type="button" onClick={st.canPrompt ? install : openSheet}
            className="inline-flex items-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold px-6 py-3.5 rounded-xl hover:bg-[#E8C96A] active:scale-[.98] transition shadow-lg">
            <Download className="w-5 h-5" aria-hidden="true" />{f('Install the app', 'Installer l’application')}
          </button>
          {apkUrl && (
            <a href={apkUrl} download className="inline-flex items-center gap-2 border border-[#C9A84C] text-[#C9A84C] font-semibold px-5 py-3 rounded-xl hover:bg-[#C9A84C]/10 transition text-sm">
              <Smartphone className="w-4 h-4" aria-hidden="true" />Android (.apk)
            </a>
          )}
          {st.platform === 'desktop' && (
            <div className="hidden lg:block bg-white p-2 rounded-xl" title={f('Scan to install on your phone', 'Scannez pour installer sur votre téléphone')}>
              <QRCode value={qrUrl} size={84} fgColor="#0A1628" />
            </div>
          )}
        </div>
      </div>
      {sheet}
    </section>
  );
}
