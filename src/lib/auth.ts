import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';
import { env } from './env';

WebBrowser.maybeCompleteAuthSession();

/** Where sign-in links and Google send people back to. */
export function authRedirect(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return Linking.createURL('/');
}

export async function signUpWithPassword(email: string, password: string, username: string, displayName: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: authRedirect(), data: { username, display_name: displayName.trim() } },
  });
  if (error) throw error;
  // Supabase answers an already-registered email like a new sign-up (so nobody can probe emails),
  // but with no login identities attached. Accounts are shared with GRAND PIX (same project).
  const alreadyRegistered = !!data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0;
  return { needsConfirmation: !data.session && !alreadyRegistered, alreadyRegistered };
}

export async function signInWithPassword(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

export async function sendPasswordReset(email: string) {
  const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : Linking.createURL('/reset-password');
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error) throw error;
}

export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: authRedirect() } });
  if (error) throw error;
}

export async function usernameAvailable(u: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('username_available', { p_username: u });
  if (error) throw error;
  return !!data;
}

export async function sendSignInLink(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo: authRedirect() } });
  if (error) throw error;
}

export const googleEnabled = env.oauthProviders.includes('google');

/** Continue with Google: a full-page redirect on the web, an in-app browser sheet on phones. */
export async function signInWithGoogle() {
  const redirectTo = authRedirect();
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw error;
    return;
  }
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return; // cancelled
  await completeFromUrl(result.url);
}

/** Phones: finish sign-in from a returned link (Google, or an email link opened in the app). */
export async function completeFromUrl(url: string) {
  const parts = new URLSearchParams([url.split('#')[1] ?? '', url.split('?')[1]?.split('#')[0] ?? ''].filter(Boolean).join('&'));
  const code = parts.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return;
  }
  const access_token = parts.get('access_token');
  const refresh_token = parts.get('refresh_token');
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) throw error;
  }
}
