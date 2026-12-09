'use client';
/**
 * Web-app install support shared by every "Get the app" button.
 *
 * The site is a Progressive Web App: once installed it opens full-screen like a
 * native app and always loads the latest version from the server, so changes
 * published in the admin reach installed phones automatically — no reinstall.
 *
 * Chrome fires `beforeinstallprompt` once, often before React mounts, so the
 * event is captured at module load and shared through a tiny store.
 */
import { createContext, useContext, useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as BeforeInstallPromptEvent; emit(); });
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; emit(); });
}

export type Platform = 'android' | 'ios' | 'desktop';
export interface InstallState { canPrompt: boolean; standalone: boolean; platform: Platform; installed: boolean }

const SERVER: InstallState = { canPrompt: false, standalone: false, platform: 'desktop', installed: false };
let snapshot: InstallState = SERVER;

function compute(): InstallState {
  const ua = navigator.userAgent;
  const platform: Platform = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    ? 'ios' : /android/i.test(ua) ? 'android' : 'desktop';
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const next = { canPrompt: !!deferred, standalone, platform, installed };
  if (next.canPrompt !== snapshot.canPrompt || next.standalone !== snapshot.standalone || next.platform !== snapshot.platform || next.installed !== snapshot.installed) snapshot = next;
  return snapshot;
}

function subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb); }; }

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, compute, () => SERVER);
}

/** Show the browser's install dialog. Returns true when the visitor accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const evt = deferred;
  await evt.prompt();
  const choice = await evt.userChoice.catch(() => ({ outcome: 'dismissed' }));
  deferred = null;
  if (choice.outcome === 'accepted') installed = true;
  emit();
  return choice.outcome === 'accepted';
}

/** Site-wide app settings from Admin → Settings → Mobile app. */
export interface AppConfig { apkUrl: string; installEnabled: boolean; siteUrl: string }
const Ctx = createContext<AppConfig>({ apkUrl: '', installEnabled: true, siteUrl: '' });
export const AppConfigProvider = Ctx.Provider;
export const useAppConfig = () => useContext(Ctx);
