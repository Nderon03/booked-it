import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { env, isConfigured } from './env';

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
    },
  },
);

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}
