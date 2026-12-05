/**
 * "Your week": Monday to Wednesday on the home screen, a short look back at last week: your
 * points, your best call, your worst, and where you finished with your friends in the Sports Brain
 * weekly league. Dismissed once per week. The same card in all three apps (keep them in step:
 * src/components/YourWeek.tsx); each app works out its own best and worst call.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useBrainWeek } from './SportsBrain';
import { useAuth } from '@/providers/AuthProvider';
import { lastWeek } from '@/lib/week';
import { c, font, radius, space } from '@/theme/tokens';

export { lastWeek };

export interface WeekCall { title: string; detail: string }
export interface WeekSummary { points: number; calls: number; best: WeekCall | null; worst: WeekCall | null }

/** Shown Monday to Wednesday, until dismissed. */
export function useShowYourWeek(): [boolean, () => void] {
  const [show, setShow] = useState(false);
  const { key } = lastWeek();
  const k = `your-week-${key}`;
  useEffect(() => {
    const day = new Date().getDay();
    if (day < 1 || day > 3) return;
    AsyncStorage.getItem(k).then((v) => setShow(!v)).catch(() => {});
  }, [k]);
  return [show, () => { setShow(false); AsyncStorage.setItem(k, '1').catch(() => {}); }];
}

export function YourWeek({ summary, onClose }: { summary: WeekSummary; onClose: () => void }) {
  const { userId } = useAuth();
  const league = useBrainWeek(1);
  const rows = league.data?.rows ?? [];
  const me = rows.find((r) => r.user_id === userId);
  const place = me && rows.length > 1 ? `${me.rank === 1 ? 'You won' : `You finished #${me.rank} of ${rows.length}`} ${league.data?.friends ? 'with your friends' : 'overall'} in the Sports Brain week` : null;
  return (
    <View style={{ gap: space(2.5), padding: space(4), borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <Ionicons name="calendar" size={15} color={c.gold} />
        <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.2, color: c.gold, flex: 1 }}>YOUR WEEK</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss your week" hitSlop={12}>
          <Ionicons name="close" size={18} color={c.muted} />
        </Pressable>
      </View>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 22, color: c.text }}>
        {summary.points} pts <Text style={{ fontFamily: font.body, fontSize: 14, color: c.muted }}>from {summary.calls} call{summary.calls === 1 ? '' : 's'}</Text>
      </Text>
      {summary.best ? <Line icon="star" color={c.good} label="Best call" call={summary.best} /> : null}
      {summary.worst ? <Line icon="close-circle" color={c.muted} label="One to forget" call={summary.worst} /> : null}
      {place ? <Text style={{ fontFamily: font.body, fontSize: 13, color: c.muted }}>{place}{me ? ` (${me.score})` : ''}.</Text> : null}
    </View>
  );
}

function Line({ icon, color, label, call }: { icon: React.ComponentProps<typeof Ionicons>['name']; color: string; label: string; call: WeekCall }) {
  return (
    <View style={{ flexDirection: 'row', gap: space(2), alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={16} color={color} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: c.text }}>{label}: {call.title}</Text>
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.muted }}>{call.detail}</Text>
      </View>
    </View>
  );
}
