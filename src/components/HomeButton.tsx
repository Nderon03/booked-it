import React from 'react';
import { Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { c } from '@/theme/tokens';
import { BackButton } from '@/components/BackButton';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Straight back to the home tab from anywhere: closes any screens on top, then shows home. */
export function goHome() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/');
}

/** Small house icon, top left. `inHeader` adds the header's left inset. */
export function HomeButton({ inHeader = false }: { inHeader?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Home"
      hitSlop={12}
      onPress={goHome}
      style={({ pressed }) => ({ paddingLeft: inHeader ? 16 : 0, paddingRight: 8, paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name="home-outline" size={21} color={c.text} />
    </Pressable>
  );
}

/** Header left for screens opened on top of the tabs: back, then home. */
export function BackHome({ fallback = '/' }: { fallback?: Href }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <BackButton fallback={fallback} />
      <HomeButton />
    </View>
  );
}

/** For screens that draw their own header: keeps the house top left while loading, on errors and when empty. */
export function WithHome({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16 }}>
        <HomeButton />
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}
