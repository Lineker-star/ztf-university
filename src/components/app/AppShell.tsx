'use client';
import { useEffect } from 'react';
import { AppConfigProvider, type AppConfig } from './install';

/**
 * Registers the service worker and shares app settings with every
 * "Get the app" button. The worker checks for updates whenever the app is
 * reopened, so installed phones always run the latest version.
 */
export default function AppShell({ config, children }: { config: AppConfig; children: React.ReactNode }) {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
    let reg: ServiceWorkerRegistration | undefined;
    const onVisible = () => { if (document.visibilityState === 'visible') reg?.update().catch(() => {}); };
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(r => { reg = r; })
      .catch(() => { /* unsupported or blocked */ });
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  return <AppConfigProvider value={config}>{children}</AppConfigProvider>;
}
