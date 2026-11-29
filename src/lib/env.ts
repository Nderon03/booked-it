import { normaliseSupabaseUrl } from './supabaseUrl';

export const env = {
  supabaseUrl: normaliseSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''),
  supabaseAnonKey: (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim().replace(/^["']|["']$/g, ''),
  appUrl: (process.env.EXPO_PUBLIC_APP_URL ?? '').trim().replace(/\/+$/, ''),
};
export const isConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
