import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLeagueScores, useReveals, useShows } from '@/lib/data';
import { hiddenShows } from '@/lib/leaderboard';
import { showXp } from '@/lib/progress';
import { rankScores } from '@game/scoring.ts';
import { Card, Empty, Label, LoadError, Loading, P, Row, Screen, Strong } from '@/components/ui';
import { when } from '@/lib/format';
import { SHOW_KIND_LABEL } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { brandColor, c, font, space } from '@/theme/tokens';

/** Every show you've played, newest first: points, rank, XP — from confirmed results only. */
export default function History() {
  const { userId, profile } = useAuth();
  const shows = useShows();
  const reveals = useReveals();
  const global = useLeagueScores('global');

  const rows = useMemo(() => {
    const all = global.data ?? [];
    const hidden = hiddenShows(shows.data ?? [], reveals.data ?? new Set(), profile?.spoiler_free !== false);
    return (shows.data ?? [])
      .filter((s) => s.status === 'settled')
      .map((s) => {
        const table = rankScores(all.filter((r) => r.show_id === s.id).map((r) => ({ ...r, boldCorrect: r.bold_correct, firstPickAt: r.first_pick_at })));
        const i = table.findIndex((r) => r.user_id === userId);
        return i < 0 ? null : { show: s, mine: table[i], rank: i + 1, of: table.length, hidden: hidden.has(s.id) };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .reverse();
  }, [global.data, shows.data, reveals.data, profile?.spoiler_free, userId]);

  if (global.isLoading || shows.isLoading) return <Loading />;
  if (global.isError || shows.isError) return <LoadError error={global.error ?? shows.error} onRetry={() => { global.refetch(); shows.refetch(); }} />;
  if (!rows.length) return <Screen><Empty icon="time-outline" title="No history yet" body="Shows you play appear here once their results are confirmed." /></Screen>;

  return (
    <Screen>
      {rows.map(({ show, mine, rank, of, hidden }) => {
        const lock = mine.breakdown.find((b) => b.isLock);
        return (
          <Card key={show.id} stripe={brandColor(show.kind)} onPress={() => router.push(`/show/${show.id}`)} style={{ paddingVertical: space(3.5) }}>
            <Row gap={3}>
              <View style={{ flex: 1, gap: 2 }}>
                <Label color={brandColor(show.kind)}>{SHOW_KIND_LABEL[show.kind]} · {when(show.starts_at)}</Label>
                <Strong style={{ fontSize: 16 }}>{show.title}</Strong>
                {hidden ? (
                  <Row gap={1.5}><Ionicons name="eye-off-outline" size={14} color={c.muted} /><P muted style={{ fontSize: 13 }}>Hidden by Spoiler Shield — tap to reveal</P></Row>
                ) : (
                  <Row gap={3}>
                    <P muted style={{ fontSize: 13 }}>#{rank} of {of}</P>
                    <P muted style={{ fontSize: 13 }}>{mine.correct} correct</P>
                    {lock ? <Row gap={1}><Ionicons name="lock-closed" size={12} color={lock.void ? c.muted : lock.correct ? c.good : c.bad} /><P muted style={{ fontSize: 13 }}>{lock.void ? 'refunded' : lock.correct ? 'landed' : 'missed'}</P></Row> : null}
                    <P style={{ fontSize: 13, color: c.gold }}>+{showXp(mine)} XP</P>
                  </Row>
                )}
              </View>
              {!hidden ? <Text style={{ fontFamily: font.displayHeavy, fontSize: 26, color: mine.points < 0 ? c.bad : c.text }}>{mine.points}</Text> : null}
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
