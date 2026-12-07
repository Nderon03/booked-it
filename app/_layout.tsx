import React, { useEffect } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemeRoot, useScheme } from '@/theme/appearance';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { CardPeekHost } from '@/components/CardPeek';
import { OutboxBanner } from '@/components/OutboxBanner';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold } from '@expo-google-fonts/barlow-condensed';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { H1, Loading, P, Screen } from '@/components/ui';
import { BackHome } from '@/components/HomeButton';
import { ConfirmProvider } from '@/components/Confirm';
import { Entrance } from '@/components/Entrance';
import { c, font } from '@/theme/tokens';
import { isConfigured } from '@/lib/env';
import { startPwa } from '@/lib/pwa';
import { registerForPush } from '@/lib/push';
import { takePendingInvite } from '@/lib/pendingInvite';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { completeFromUrl } from '@/lib/auth';
import { usePageTitle } from '@/components/usePageTitle';

/**
 * Self-healing sign-in: if requests start failing because the session token is stale or broken,
 * refresh it once and retry everything; if it can't be refreshed, sign out cleanly so the person
 * gets the sign-in screen instead of "Couldn't load".
 */
const AUTH_ERROR = /jwt|token|not authenticated|invalid claim|401|unauthori[sz]ed|refresh_token/i;
let healing: Promise<void> | null = null;
function healAuth(error: unknown) {
  const msg = `${(error as { message?: string })?.message ?? ''} ${(error as { code?: string })?.code ?? ''}`;
  if (!AUTH_ERROR.test(msg) || healing) return;
  healing = (async () => {
    const { error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError) await supabase.auth.signOut({ scope: 'local' });
    else await queryClient.invalidateQueries();
  })().finally(() => setTimeout(() => (healing = null), 10_000));
}
const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: healAuth }),
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
});

function Gate() {
  const { session, initialising, userId } = useAuth();
  const segments = useSegments();
  const open = ['sign-in', 'sign-up', 'forgot-password', 'reset-password', 'join', 'about', 'blitz'].includes(segments[0] ?? '');

  useEffect(() => {
    if (initialising) return;
    if (!session && !open) router.replace('/sign-in');
    if (session && (segments[0] === 'sign-in' || segments[0] === 'sign-up' || segments[0] === 'forgot-password')) {
      // came from an invite link → go back to it
      takePendingInvite().then((code) => router.replace(code ? (code.startsWith('blitz/') ? `/${code}` : `/join/${code}`) : '/'));
    }
  }, [session, initialising, open, segments]);

  useEffect(() => {
    if (userId) registerForPush(userId).catch(() => {});
  }, [userId]);
  useEffect(() => { startPwa(); }, []);

  // phones: a sign-in link opened from the email lands here with the session in the URL
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const handle = (url: string | null) => {
      if (url && /access_token=|[?&]code=/.test(url)) completeFromUrl(url).catch(() => {});
    };
    Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', ({ url }) => handle(url));
    return () => sub.remove();
  }, []);

  usePageTitle();

  if (initialising) return <Loading />;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        headerTitleStyle: { fontFamily: font.display, fontSize: 20 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="sign-up" options={{ headerShown: false }} />
      <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
      <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      <Stack.Screen name="show/[id]" options={{ title: 'Card', headerLeft: () => <BackHome fallback="/" /> }} />
      <Stack.Screen name="group/[id]" options={{ title: 'Group', headerLeft: () => <BackHome fallback="/groups" /> }} />
      <Stack.Screen name="join/[code]" options={{ title: 'Join group', headerLeft: () => <BackHome fallback="/groups" /> }} />
      <Stack.Screen name="admin/index" options={{ title: 'Admin', headerLeft: () => <BackHome fallback="/me" /> }} />
      <Stack.Screen name="admin/show/[id]" options={{ title: 'Edit card', headerLeft: () => <BackHome fallback="/admin" /> }} />
      <Stack.Screen name="admin/storyline" options={{ title: 'Storyline', headerLeft: () => <BackHome fallback="/admin" /> }} />
      <Stack.Screen name="blitz/index" options={{ title: 'Blitz', headerLeft: () => <BackHome fallback="/" /> }} />
      <Stack.Screen name="blitz/[code]" options={{ title: 'Blitz', headerLeft: () => <BackHome fallback="/blitz" /> }} />
      <Stack.Screen name="history" options={{ title: 'History', headerLeft: () => <BackHome fallback="/me" /> }} />
      <Stack.Screen name="friends" options={{ title: 'Friends', headerLeft: () => <BackHome fallback="/me" /> }} />
      <Stack.Screen name="player/[id]" options={{ title: 'Player', headerLeft: () => <BackHome fallback="/me" /> }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  if (!loaded) return <Loading />;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ConfirmProvider>
            <ThemeRoot>
              <Bar />
              {isConfigured ? <Gate /> : <NotConfigured />}
              <Entrance />
              {isConfigured ? <CardPeekHost /> : null}
              {isConfigured ? <OutboxBanner /> : null}
            </ThemeRoot>
          </ConfirmProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Bar() {
  return <StatusBar style={useScheme() === 'light' ? 'dark' : 'light'} />;
}

function NotConfigured() {
  return (
    <Screen>
      <H1>Setup needed</H1>
      <P muted>Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (see .env.example and the README), then restart.</P>
    </Screen>
  );
}
