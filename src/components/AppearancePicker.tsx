/** System / Dark / Light. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { setAppearance, useAppearance } from '@/theme/appearance';
import type { AppearancePref } from '@/theme/tokens';
import { c, font } from '@/theme/tokens';

const OPTIONS: { key: AppearancePref; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { key: 'dark', label: 'Dark', icon: 'moon-outline' },
  { key: 'light', label: 'Light', icon: 'sunny-outline' },
];

export function AppearancePicker() {
  const pref = useAppearance();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.muted }}>Appearance</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
        {OPTIONS.map((o) => {
          const on = pref === o.key;
          return (
            <Pressable key={o.key} onPress={() => setAppearance(o.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${o.label} appearance`}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? c.surface : 'transparent', borderWidth: on ? 1 : 0, borderColor: c.borderStrong }}>
              <Ionicons name={o.icon} size={15} color={on ? c.text : c.muted} />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: on ? c.text : c.muted }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
