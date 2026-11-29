import React from 'react';
import { Pressable } from 'react-native';
import { Tabs, router } from 'expo-router';
import { useAuth } from '@/providers/AuthProvider';
import { Ionicons } from '@expo/vector-icons';
import { Logo } from '@/components/Logo';
import { c, font } from '@/theme/tokens';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const icon = (on: Icon, off: Icon) => ({ color, focused, size }: { color: string; focused: boolean; size: number }) => <Ionicons name={focused ? on : off} color={color} size={size - 2} />;

export default function TabsLayout() {
  const { profile } = useAuth();
  const adminButton = profile?.is_admin
    ? () => (
        <Pressable accessibilityRole="button" accessibilityLabel="Admin" hitSlop={10} onPress={() => router.push('/admin')} style={{ paddingHorizontal: 16 }}>
          <Ionicons name="construct-outline" size={22} color={c.gold} />
        </Pressable>
      )
    : undefined;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        headerTitleStyle: { fontFamily: font.displayHeavy, fontSize: 24, letterSpacing: 0.4 },
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, height: 62, paddingTop: 6 },
        tabBarActiveTintColor: c.text,
        tabBarInactiveTintColor: c.faint,
        tabBarLabelStyle: { fontFamily: font.bodySemi, fontSize: 11, marginBottom: 6 },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Shows', headerTitle: () => <Logo size={22} />, headerRight: adminButton, tabBarIcon: icon('flash', 'flash-outline') as never }} />
      <Tabs.Screen name="deep-cut" options={{ title: 'Deep Cut', headerTitle: 'DEEP CUT', headerShown: false, tabBarIcon: icon('diamond', 'diamond-outline') as never }} />
      <Tabs.Screen name="groups" options={{ title: 'Groups', headerTitle: 'GROUPS', tabBarIcon: icon('people', 'people-outline') as never }} />
      <Tabs.Screen name="me" options={{ title: 'Me', headerTitle: 'ME', tabBarIcon: icon('person-circle', 'person-circle-outline') as never }} />
    </Tabs>
  );
}
