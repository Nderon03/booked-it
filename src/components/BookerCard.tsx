/**
 * Booker mode on the home screen: the open long-range card(s) with your progress and how big the
 * early-call bonus still is, plus the top of the Booker table once a Booker card has settled.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLeagueScores, useMyProgress, useProfiles, useReveals, useShows } from '@/lib/data';
import { bookerTable, earlyBonusNow, isBooker } from '@/lib/booker';
import { hiddenShows } from '@/lib/leaderboard';
import { countdown } from '@/lib/format';
import { useAuth } from '@/providers/AuthProvider';
import { Card, Label, P, ProgressBar, Row, Strong } from './ui';
import { c, font, space } from '@/theme/tokens';

export function BookerCard({ now }: { now: number }) {
  const shows = useShows();
  const reveals = useReveals();
  const global = useLeagueScores('global');
  const { userId, profile } = useAuth();
  const bookers = (shows.data ?? []).filter(isBooker);
  const open = bookers.filter((s) => s.status === 'published' && Date.parse(s.locks_at) > now);
  const waiting = bookers.filter((s) => s.status === 'published' && Date.parse(s.locks_at) <= now);
  const progress = useMyProgress(open.map((s) => s.id));
  const hidden = hiddenShows(shows.data ?? [], reveals.data ?? new Set(), profile?.spoiler_free !== false);
  const table = bookerTable(global.data ?? [], shows.data ?? [], hidden).slice(0, 3);
  const names = useProfiles(table.map((r) => r.userId));
  if (!open.length && !waiting.length && !table.length) return null;
  const go = open[0] ?? waiting[0];
  return (
    <Card onPress={go ? () => router.push(`/show/${go.id}`) : undefined} style={{ padding: space(4), gap: space(3), borderColor: `${c.gold}55` }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={2}>
          <Ionicons name="briefcase" size={16} color={c.gold} />
          <Label color={c.gold}>Booker mode</Label>
        </Row>
        <Label>Long-range calls</Label>
      </Row>
      {open.map((s) => {
        const p = progress.data?.get(s.id);
        const bonus = earlyBonusNow(s, now);
        return (
          <View key={s.id} style={{ gap: space(1.5) }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }} gap={2}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 22, color: c.text, textTransform: 'uppercase' }} numberOfLines={1}>{s.title.replace(/^Booker:\s*/, '')}</Text>
                <P muted style={{ fontSize: 13 }}>
                  {p && p.total ? (p.picked >= p.total ? `All ${p.total} called` : `${p.picked} of ${p.total} called`) : 'Your calls'} · closes in {countdown(s.locks_at, now)}
                </P>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 20, color: c.gold }}>×{bonus.toFixed(2).replace(/0$/, '')}</Text>
                <P faint style={{ fontSize: 11 }}>early bonus now</P>
              </View>
            </Row>
            {p && p.total ? <ProgressBar value={p.picked / p.total} color={c.gold} /> : null}
            <Row gap={1} style={{ justifyContent: 'flex-end' }}>
              <P style={{ fontSize: 13, color: c.gold }}>{p && p.picked ? 'See your calls' : 'Make your calls'}</P>
              <Ionicons name="chevron-forward" size={14} color={c.gold} />
            </Row>
          </View>
        );
      })}
      {waiting.map((s) => <P key={s.id} muted style={{ fontSize: 13 }}>{s.title.replace(/^Booker:\s*/, '')}: calls locked, scored once the results are in.</P>)}
      {table.length ? (
        <View style={{ gap: space(1.5), borderTopWidth: open.length ? 1 : 0, borderTopColor: c.border, paddingTop: open.length ? space(3) : 0 }}>
          <Label>Booker table</Label>
          {table.map((r, i) => (
            <Row key={r.userId} gap={2}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 15, color: i === 0 ? c.gold : c.muted, width: 20 }}>{i + 1}</Text>
              <Strong style={{ flex: 1, fontSize: 14, color: r.userId === userId ? c.gold : c.text }} numberOfLines={1}>{names.data?.get(r.userId)?.display_name ?? '…'}</Strong>
              <P muted style={{ fontSize: 13 }}>{r.points} pts</P>
            </Row>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
