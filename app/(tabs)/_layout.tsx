import React from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Tabs, router } from 'expo-router';
import { useAuth } from '@/providers/AuthProvider';
import { Ionicons } from '@expo/vector-icons';
import { Logo } from '@/components/Logo';
import { useFriendships } from '@/lib/social';
import { c, font } from '@/theme/tokens';
import { HomeButton } from '@/components/HomeButton';
import { useDeepCutToday } from '@/deepcut/api';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
// the active tab gets a slanted red bar above it, like the live-show tag on a broadcast
const icon = (on: Icon, off: Icon) => ({ color, focused, size }: { color: string; focused: boolean; size: number }) => (
  <View style={{ alignItems: 'center' }}>
    <View style={{ position: 'absolute', top: -12, width: 28, height: 3, backgroundColor: focused ? c.primary : 'transparent', transform: [{ skewX: '-20deg' }] }} />
    <Ionicons name={focused ? on : off} color={color} size={size - 2} />
  </View>
);

/** A small dot on a tab: today's daily game is waiting. */
const DOT = { minWidth: 8, width: 8, height: 8, borderRadius: 4, paddingHorizontal: 0, fontSize: 1, lineHeight: 8, color: 'transparent', backgroundColor: c.primary, top: 4 } as const;

export default function TabsLayout() {
  const dc = useDeepCutToday();
  const quizWaiting = !!dc.data?.questions?.length && !dc.data.questions.some((q) => q.mine);
  const narrow = useWindowDimensions().width < 360;
  const { profile } = useAuth();
  // friend requests waiting on you show as a badge on the Me tab
  const requests = useFriendships().data?.incoming.length ?? 0;
  const adminButton = profile?.is_admin
    ? () => (
        <Pressable accessibilityRole="button" accessibilityLabel="Admin" hitSlop={10} onPress={() => router.push('/admin')} style={{ paddingHorizontal: 16 }}>
          <Ionicons name="construct-outline" size={22} color={c.gold} />
        </Pressable>
      )
    : undefined;
  return (
    <Tabs
      screenOptions={({ route }) => ({
        // every tab but home gets a house, top left, to jump straight back
        headerLeft: route.name === 'index' ? undefined : () => <HomeButton inHeader />,
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        headerTitleStyle: { fontFamily: font.displayHeavy, fontSize: 26, letterSpacing: 0.6 },
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: c.tabBar, borderTopColor: 'rgba(229,72,63,0.35)', height: 70, paddingTop: 8 },
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.faint,
        // narrow phones: smaller labels so nothing is cut off
        tabBarLabelStyle: { fontFamily: font.display, fontSize: narrow ? 11 : 12.5, lineHeight: 15, letterSpacing: narrow ? 0.4 : 0.8, textTransform: 'uppercase', marginBottom: 8 },
        sceneStyle: { backgroundColor: c.bg },
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Shows', headerTitle: () => <Logo size={22} />, headerRight: adminButton, tabBarIcon: icon('flash', 'flash-outline') as never }} />
      <Tabs.Screen name="deep-cut" options={{ tabBarBadge: quizWaiting ? '' : undefined, tabBarBadgeStyle: DOT, title: 'Deep Cut', headerTitle: 'DEEP CUT', headerShown: false, tabBarIcon: icon('diamond', 'diamond-outline') as never }} />
      <Tabs.Screen name="groups" options={{ title: 'Groups', headerTitle: 'GROUPS', tabBarIcon: icon('people', 'people-outline') as never }} />
      <Tabs.Screen name="me" options={{ title: 'Me', headerTitle: 'ME', tabBarIcon: icon('person-circle', 'person-circle-outline') as never, tabBarBadge: requests || undefined, tabBarBadgeStyle: { backgroundColor: c.primary, color: '#fff', fontFamily: font.bodySemi, fontSize: 11 } }} />
    </Tabs>
  );
}
