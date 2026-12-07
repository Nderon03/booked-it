/** One compact row: "Blitz a friend", or how many Blitzes are waiting for your go. Same in all three apps. */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';
import { useBlitzMine } from './api';
import { BLITZ_APP } from './app';

export function BlitzPromo() {
  const { session } = useAuth();
  const mine = useBlitzMine();
  if (!session) return null;
  const games = mine.data ?? [];
  const yourGo = games.filter((g) => g.my_state !== 'done').length;
  const fresh = games.filter((g) => g.my_state === 'done' && g.them?.state === 'done' && Date.now() - Date.parse(g.created_at) < 2 * 86_400_000).length;
  const sub = yourGo ? `${yourGo} waiting for your go` : fresh ? 'A result is in. Tap to see who won' : `60 seconds, ${BLITZ_APP.same}, you vs a friend`;
  return (
    <Pressable onPress={() => router.push('/blitz')} accessibilityRole="button" accessibilityLabel={`Blitz. ${sub}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: yourGo ? c.primary : c.border, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="flash" size={18} color={c.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: c.text }}>Blitz a friend</Text>
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: yourGo ? c.primary : c.muted }} numberOfLines={1}>{sub}</Text>
      </View>
      {yourGo ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: c.onPrimary }}>{yourGo}</Text></View> : null}
      <Ionicons name="chevron-forward" size={16} color={c.faint} />
    </Pressable>
  );
}
