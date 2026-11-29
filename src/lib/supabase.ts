import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { env, isConfigured } from './env';

/**
 * A simple in-app lock for the auth session. The browser's default (navigator.locks) can get stuck
 * after a sign-in redirect, which leaves every request waiting forever. This one queues callers
 * but never waits more than a few seconds for the previous holder.
 */
let tail: Promise<unknown> = Promise.resolve();
async function appLock<R>(_name: string, acquireTimeout: number, fn: () => Promise<R>): Promise<R> {
  const previous = tail;
  let release!: () => void;
  tail = new Promise<void>((r) => (release = r));
  const wait = Math.min(acquireTimeout > 0 ? acquireTimeout : 5000, 5000);
  await Promise.race([previous.catch(() => undefined), new Promise((r) => setTimeout(r, wait))]);
  try {
    return await fn();
  } finally {
    release();
  }
}

/** Every request gives up after 20s, so screens show "Couldn't load" instead of spinning forever. */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20_000);
  init?.signal?.addEventListener?.('abort', () => ctl.abort());
  return fetch(input, { ...init, signal: ctl.signal }).finally(() => clearTimeout(timer));
};

/** Public client (anon key). Every request is checked by Row Level Security on the server. */
export const supabase = createClient(
  isConfigured ? env.supabaseUrl : 'https://example.supabase.co',
  isConfigured ? env.supabaseAnonKey : 'public-anon-key-not-configured',
  {
    auth: {
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      lock: appLock,
    },
    global: { fetch: fetchWithTimeout },
  },
);

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}
