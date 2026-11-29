import React from 'react';
import { Pressable } from 'react-native';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { c } from '@/theme/tokens';

/** Back that always goes somewhere: the previous screen, or a sensible home when there's no history (opened from a link, refreshed). */
export function BackButton({ fallback = '/' }: { fallback?: Href }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={12}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      style={({ pressed }) => ({ paddingRight: 12, paddingVertical: 4, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name="chevron-back" size={26} color={c.text} />
    </Pressable>
  );
}
