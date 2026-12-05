/**
 * Sports Brain: one rating across Booked It (wrestling), Grand Pix (F1) and League of My Own
 * (football), the three apps that share one sign-in. In each app it's your hit rate over the last
 * 120 days as a percentile of that app's players; added up it's out of 300. The weekly league is
 * this week's hit rate in each sport, added up (also out of 300), between you and your friends.
 * The same panel is in all three apps (keep them in step: src/components/SportsBrain.tsx).
 */
import React, { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { rpc } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, scheme, space } from '@/theme/tokens';

export interface BrainRow { rank: number; user_id: string; display_name: string; brain: number; apps: number; wrestling: number | null; f1: number | null; football: number | null }

export const SPORTS = [
  { key: 'wrestling', label: 'Wrestling', app: 'Booked It', url: 'https://booked-it-wwe.netlify.app', color: '#E5483F' },
  { key: 'f1', label: 'F1', app: 'Grand Pix', url: 'https://grand-pix.netlify.app', color: '#2F80ED' },
  { key: 'football', label: 'Football', app: 'League of My Own', url: 'https://league-of-my-own.netlify.app', color: '#7B3FF2' },
] as const;

/** Each sport's colour as text: lighter on dark, deeper on light, so it reads at 4.5:1 or better. */
const INK = {
  dark: { wrestling: '#F0625A', f1: '#5A9BF2', football: '#A07CFF' },
  light: { wrestling: '#C0322A', f1: '#1F63C4', football: '#6A2FDB' },
} as const;
const ink = (k: (typeof SPORTS)[number]['key']) => INK[scheme === 'light' ? 'light' : 'dark'][k];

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

export interface WeekRow { rank: number; user_id: string; display_name: string; score: number; apps: number; wrestling: number | null; f1: number | null; football: number | null; calls: number; week_start: string }

/** This week (0) or last week (1), between you and your friends; everyone if you've no friends playing. */
export function useBrainWeek(week: 0 | 1) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['sports-brain-week', userId, week],
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const friends = (await rpc<WeekRow[] | null>('sports_brain_week', { p_week: week, p_friends: true, p_limit: 10 }, { schema: 'public' })) ?? [];
      if (friends.some((r) => r.user_id !== userId)) return { rows: friends, friends: true };
      return { rows: (await rpc<WeekRow[] | null>('sports_brain_week', { p_week: week, p_friends: false, p_limit: 10 }, { schema: 'public' })) ?? [], friends: false };
    },
  });
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

export function SportsBrain({ here }: { here: (typeof SPORTS)[number]['key'] }) {
  const [tab, setTab] = useState<'week' | 'rating'>('week');
  return (
    <View style={{ gap: space(3), padding: space(4), borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) }}>
        <View style={{ gap: 2, flexShrink: 1 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 18, letterSpacing: 1, color: c.text }}>SPORTS BRAIN</Text>
          <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.muted }}>Wrestling, F1 and football. One sign-in.</Text>
        </View>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, padding: 2 }}>
          {([['week', 'This week'], ['rating', 'Rating']] as const).map(([k, label]) => {
            const on = tab === k;
            return (
              <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={6}
                style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: on ? c.text : 'transparent' }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: on ? c.surface : c.muted }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {tab === 'week' ? <BrainWeek here={here} /> : <BrainRating here={here} />}
    </View>
  );
}

/** One row per sport: your number, a bar, and the other two apps one tap away. */
function SportRows({ here, value, empty }: { here: (typeof SPORTS)[number]['key']; value: (k: (typeof SPORTS)[number]['key']) => number | null; empty: string }) {
  return (
    <>
      {SPORTS.map((s) => {
        const v = value(s.key);
        return (
          <View key={s.key} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.text }}>{s.label} <Text style={{ fontFamily: font.body, color: c.faint }}>· {s.app}</Text></Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                {v != null ? (
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.text }}>{v}</Text>
                ) : s.key === here ? (
                  <Text style={{ fontFamily: font.body, fontSize: 12, color: c.faint }}>{empty}</Text>
                ) : null}
                {/* the other two apps are always one tap away */}
                {s.key !== here ? (
                  <Pressable onPress={() => Linking.openURL(s.url)} accessibilityRole="link" hitSlop={8}>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: ink(s.key) }}>Play {s.app} →</Text>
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
    </>
  );
}

/** A league table row: rank, name, which sports they played, score. */
function TableRow({ rank, name, mine, played, score }: { rank: number; name: string; mine: boolean; played: (k: (typeof SPORTS)[number]['key']) => boolean; score: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.border }}>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 14, width: 26, color: rank === 1 ? c.gold : c.muted }}>{rank}</Text>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, flex: 1, color: mine ? c.primary : c.text }} numberOfLines={1}>{name}</Text>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {SPORTS.map((s) => <View key={s.key} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: played(s.key) ? s.color : c.border }} />)}
      </View>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: c.text, width: 34, textAlign: 'right' }}>{score}</Text>
    </View>
  );
}

/** The weekly league: this week's hit rate in each sport, added up, against your friends. */
function BrainWeek({ here }: { here: (typeof SPORTS)[number]['key'] }) {
  const { userId } = useAuth();
  const q = useBrainWeek(0);
  const last = useBrainWeek(1);
  if (q.isLoading) return <View style={{ height: 120 }} />;
  if (q.isError) return <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.faint }}>Couldn’t load this week.</Text>;
  const { rows, friends } = q.data ?? { rows: [], friends: false };
  const me = rows.find((r) => r.user_id === userId);
  const others = rows.filter((r) => r.user_id !== userId).length;
  const winner = last.data?.rows.find((r) => r.rank === 1);
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.muted, flexShrink: 1 }}>
          {me ? `${ordinal(me.rank)} of ${rows.length} ${friends ? 'with your friends' : 'this week'}` : 'Your week starts with 3 results in any sport.'}
        </Text>
        {me ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, color: c.gold, lineHeight: 32 }}>{me.score}</Text>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: c.faint }}>of 300 this week</Text>
          </View>
        ) : null}
      </View>
      <SportRows here={here} value={(k) => (me ? me[k] : null)} empty="3 results to count" />
      {others ? (
        <View style={{ gap: 2 }}>
          {rows.map((r) => <TableRow key={r.user_id} rank={r.rank} name={r.display_name} mine={r.user_id === userId} played={(k) => r[k] != null} score={r.score} />)}
        </View>
      ) : null}
      <Text style={{ fontFamily: font.body, fontSize: 12, color: c.faint }}>
        {winner ? `Last week: ${winner.user_id === userId ? 'you' : winner.display_name} won with ${winner.score}. ` : ''}
        Your hit rate in each sport this week (Monday to Sunday), added up.{friends ? '' : ' Add friends in any of the three games to make it your league.'}
      </Text>
    </>
  );
}

/** The all-time rating: 120 days, as percentiles of each app's players. */
function BrainRating({ here }: { here: (typeof SPORTS)[number]['key'] }) {
  const { userId } = useAuth();
  const q = useSportsBrain();
  const [open, setOpen] = useState(false);
  if (q.isLoading) return <View style={{ height: 120 }} />;
  if (q.isError) return <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.faint }}>Couldn’t load your rating.</Text>;
  const rows = q.data ?? [];
  const me = rows.find((r) => r.user_id === userId);
  const top = rows.filter((r) => r.rank <= 10);

  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.muted, flexShrink: 1 }}>{me ? `${brainTitle(me.brain, me.apps)} · #${me.rank}` : 'Needs 10 results in a sport.'}</Text>
        {me ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, color: c.gold, lineHeight: 32 }}>{me.brain}</Text>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: c.faint }}>of 300</Text>
          </View>
        ) : null}
      </View>
      <SportRows here={here} value={(k) => (me ? me[k] : null)} empty="10 results to rate" />
      <Text style={{ fontFamily: font.body, fontSize: 12, color: c.faint }}>
        Each sport scores up to 100: how your hit rate over the last 120 days ranks against that app’s players (needs 10 results). Play all three to go for the championship.
      </Text>
      {top.length ? (
        <>
          <Pressable onPress={() => setOpen((x) => !x)} accessibilityRole="button" hitSlop={6}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.primary }}>{open ? 'Hide the championship' : 'The Sports Brain championship'}</Text>
          </Pressable>
          {open ? (
            <View style={{ gap: 2 }}>
              {(me && me.rank > 10 ? [...top, me] : top).map((r) => <TableRow key={r.user_id} rank={r.rank} name={r.display_name} mine={r.user_id === userId} played={(k) => r[k] != null} score={r.brain} />)}
            </View>
          ) : null}
        </>
      ) : null}
    </>
  );
}

/** "More from us": the other two apps, on the Me tab (always there, signed in or not). */
export function OtherGames({ here }: { here: (typeof SPORTS)[number]['key'] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: space(3) }}>
      <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.faint }}>More from us:</Text>
      {SPORTS.filter((s) => s.key !== here).map((s) => (
        <Pressable key={s.key} onPress={() => Linking.openURL(s.url)} accessibilityRole="link" hitSlop={8}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: ink(s.key) }}>{s.app} ({s.label}) →</Text>
        </Pressable>
      ))}
    </View>
  );
}
