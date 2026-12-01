/**
 * The web app as a home-screen app: service worker, "Install" prompt, and Web Push reminders.
 * All no-ops on iOS/Android builds (those use real push via expo-notifications).
 */
import { Platform } from 'react-native';
import { env } from './env';
import { supabase } from './supabase';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const web = Platform.OS === 'web' && typeof window !== 'undefined';

export function startPwa() {
  if (!web) return;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own, nicer button
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((l) => l()); });
}

export const onInstallChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Already running from the home screen? */
export function isStandalone(): boolean {
  if (!web) return true;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export const isIOS = () => web && /iphone|ipad|ipod/i.test(navigator.userAgent);
export const canPromptInstall = () => !!deferred;
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  listeners.forEach((l) => l());
  return outcome === 'accepted';
}

// ── Web Push reminders ─────────────────────────────────────────────────────────────────────
export function webPushSupported(): boolean {
  return web && !!env.vapidPublicKey && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
/** iOS only allows web notifications for apps added to the home screen. */
export const webPushNeedsInstall = () => isIOS() && !isStandalone();

function keyBytes(base64: string): Uint8Array {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

export async function webPushState(): Promise<'on' | 'off' | 'blocked' | 'unsupported'> {
  if (!webPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

export async function enableWebPush(userId: string): Promise<'on' | 'blocked' | 'unsupported'> {
  if (!webPushSupported()) return 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'blocked';
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(env.vapidPublicKey) as unknown as BufferSource }));
  const { error } = await supabase.from('profiles').update({ web_push: sub.toJSON() } as never).eq('id', userId);
  if (error) throw error;
  return 'on';
}

export async function disableWebPush(userId: string) {
  if (!web || !('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  await (await reg?.pushManager.getSubscription())?.unsubscribe().catch(() => {});
  await supabase.from('profiles').update({ web_push: null } as never).eq('id', userId);
}
