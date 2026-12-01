import { normaliseSupabaseUrl } from './supabaseUrl';

export const env = {
  supabaseUrl: normaliseSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''),
  supabaseAnonKey: (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim().replace(/^["']|["']$/g, ''),
  appUrl: (process.env.EXPO_PUBLIC_APP_URL ?? '').trim().replace(/\/+$/, ''),
  /** sign-in providers switched on in Supabase, e.g. "google". Empty = email link only. */
  /** public half of the Web Push key pair (reminders on the web / home-screen app). Empty = off. */
  vapidPublicKey: (process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim(),
  oauthProviders: (process.env.EXPO_PUBLIC_OAUTH_PROVIDERS ?? '').split(',').map((x: string) => x.trim().toLowerCase()).filter(Boolean),
};
export const isConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
