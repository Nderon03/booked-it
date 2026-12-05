/**
 * Sports Brain: one rating across Booked It (wrestling), Grand Pix (F1) and League of My Own
 * (football), the three apps that share one sign-in. In each app it's your hit rate over the last
 * 120 days as a percentile of that app's players; added up it's out of 300. The same panel is in
 * all three apps (keep them in step: src/components/SportsBrain.tsx).
 */
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { rpc } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

export interface BrainRow { rank: number; user_id: string; display_name: string; brain: number; apps: number; wrestling: number | null; f1: number | null; football: number | null }

export const SPORTS = [
  { key: 'wrestling', label: 'Wrestling', app: 'Booked It', url: 'https://booked-it-wwe.netlify.app', color: '#E5483F' },
  { key: 'f1', label: 'F1', app: 'Grand Pix', url: 'https://grand-pix.netlify.app', color: '#2F80ED' },
  { key: 'football', label: 'Football', app: 'League of My Own', url: 'https://league-of-my-own.netlify.app', color: '#7B3FF2' },
] as const;

/** "Top 5%" style line for a percentile. */
export function brainTitle(brain: number, apps: number): string {
  if (apps === 3 && brain >= 240) return 'All-rounder elite';
  if (apps === 3) return 'All-rounder';
  if (brain >= 180) return 'Specialist, sharp';
  return apps === 1 ? 'One-sport fan' : 'Two-sport fan';
}

export function useSportsBrain() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['sports-brain', userId],
    enabled: !!userId,
    staleTime: 10 * 60_000,
    queryFn: async () => (await rpc<BrainRow[] | null>('sports_brain', { p_limit: 10 }, { schema: 'public' })) ?? [],
  });
}

export function SportsBrain({ here }: { here: (typeof SPORTS)[number]['key'] }) {
  const { userId } = useAuth();
  const q = useSportsBrain();
  const [open, setOpen] = useState(false);
  if (q.isLoading || q.isError) return null;
  const rows = q.data ?? [];
  const me = rows.find((r) => r.user_id === userId);
  const top = rows.filter((r) => r.rank <= 10);

  return (
    <View style={{ gap: space(3), padding: space(4), borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 18, letterSpacing: 1, color: c.text }}>SPORTS BRAIN</Text>
          <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.muted }}>Across wrestling, F1 and football. One sign-in, one rating.</Text>
        </View>
        {me ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, color: c.gold, lineHeight: 32 }}>{me.brain}</Text>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: c.faint }}>of 300 · #{me.rank}</Text>
          </View>
        ) : null}
      </View>

      {SPORTS.map((s) => {
        const v = me ? me[s.key] : null;
        return (
          <View key={s.key} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.text }}>{s.label} <Text style={{ fontFamily: font.body, color: c.faint }}>· {s.app}</Text></Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                {v != null ? (
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.text }}>{v}</Text>
                ) : s.key === here ? (
                  <Text style={{ fontFamily: font.body, fontSize: 12, color: c.faint }}>10 results to rate</Text>
                ) : null}
                {/* the other two apps are always one tap away */}
                {s.key !== here ? (
                  <Pressable onPress={() => Linking.openURL(s.url)} accessibilityRole="link" hitSlop={8}>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: s.color }}>Play {s.app} →</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.border, overflow: 'hidden' }}>
              <View style={{ width: `${v ?? 0}%`, height: '100%', borderRadius: 3, backgroundColor: s.color }} />
            </View>
          </View>
        );
      })}

      <Text style={{ fontFamily: font.body, fontSize: 12, color: c.faint }}>
        {me ? `${brainTitle(me.brain, me.apps)}. ` : ''}Each sport scores up to 100: how your hit rate over the last 120 days ranks against that app’s players (needs 10 results). Play all three to go for the championship.
      </Text>

      {top.length ? (
        <>
          <Pressable onPress={() => setOpen((x) => !x)} accessibilityRole="button" hitSlop={6}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.primary }}>{open ? 'Hide the championship' : 'The Sports Brain championship'}</Text>
          </Pressable>
          {open ? (
            <View style={{ gap: 2 }}>
              {(me && me.rank > 10 ? [...top, me] : top).map((r) => (
                <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.border }}>
                  <Text style={{ fontFamily: font.displayHeavy, fontSize: 14, width: 26, color: r.rank === 1 ? c.gold : c.muted }}>{r.rank}</Text>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, flex: 1, color: r.user_id === userId ? c.primary : c.text }} numberOfLines={1}>{r.display_name}</Text>
                  <View style={{ flexDirection: 'row', gap: 3 }}>
                    {SPORTS.map((s) => <View key={s.key} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: r[s.key] != null ? s.color : c.border }} />)}
                  </View>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: c.text, width: 34, textAlign: 'right' }}>{r.brain}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** "More from us": the other two apps, on the Me tab (always there, signed in or not). */
export function OtherGames({ here }: { here: (typeof SPORTS)[number]['key'] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: space(3) }}>
      <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.faint }}>More from us:</Text>
      {SPORTS.filter((s) => s.key !== here).map((s) => (
        <Pressable key={s.key} onPress={() => Linking.openURL(s.url)} accessibilityRole="link" hitSlop={8}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: s.color }}>{s.app} ({s.label}) →</Text>
        </Pressable>
      ))}
    </View>
  );
}
