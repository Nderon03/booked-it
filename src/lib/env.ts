export const env = {
  supabaseUrl: (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, ''),
  supabaseAnonKey: (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim(),
  appUrl: (process.env.EXPO_PUBLIC_APP_URL ?? '').trim().replace(/\/+$/, ''),
};
export const isConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);
