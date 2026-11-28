import React, { useMemo, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useGroup, useLeagueScores, useProfiles, useReveals, useSeasons, useShows } from '@/lib/data';
import { rpc } from '@/lib/api';
import { standings, hiddenShows } from '@/lib/leaderboard';
import { shareInvite } from '@/lib/invite';
import { Button, Card, Chip, Empty, H1, H2, Label, Loading, P, Row, Screen } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, space } from '@/theme/tokens';

type View_ = 'last' | 'season' | 'all';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isGlobal = id === 'global';
  const group = useGroup(id);
  const scores = useLeagueScores(id);
  const shows = useShows();
  const seasons = useSeasons();
  const reveals = useReveals();
  const { profile, userId } = useAuth();
  const qc = useQueryClient();
  const [view, setView] = useState<View_>('season');

  const settled = (shows.data ?? []).filter((s) => s.status === 'settled');
  const hidden = hiddenShows(settled, reveals.data ?? new Set(), profile?.spoiler_free !== false);
  const visible = settled.filter((s) => !hidden.has(s.id));
  const lastShow = visible[visible.length - 1];
  const nowIso = new Date().toISOString();
  const season = (seasons.data ?? []).find((s) => s.starts_at <= nowIso && nowIso < s.ends_at) ?? (seasons.data ?? []).slice(-1)[0];

  const table = useMemo(() => standings({
    scores: scores.data ?? [],
    shows: settled,
    hiddenShowIds: hidden,
    onlyShowId: view === 'last' ? lastShow?.id ?? '__none__' : null,
    range: view === 'season' && season ? { from: season.starts_at, to: season.ends_at } : null,
  }), [scores.data, settled, hidden, view, lastShow, season]);

  const ids = isGlobal ? table.slice(0, 100).map((r) => r.userId) : [];
  const globalNames = useProfiles(ids);
  const nameOf = (uid: string) =>
    isGlobal ? globalNames.data?.get(uid)?.display_name ?? '…' : group.data?.members.find((m) => m.user_id === uid)?.profiles?.display_name ?? 'Former member';

  if ((!isGlobal && group.isLoading) || scores.isLoading) return <Loading />;
  const g = group.data?.group;

  async function leave() {
    const go = async () => {
      await rpc('leave_group', { p_group: id });
      await qc.invalidateQueries({ queryKey: ['groups'] });
      router.back();
    };
    if (Platform.OS === 'web') { if (window.confirm('Leave this group?')) await go(); }
    else Alert.alert('Leave group?', 'Your past scores stay in the table.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: go }]);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: isGlobal ? 'Everyone' : g?.name ?? 'Group' }} />
      {!isGlobal && g ? (
        <Card tone="primary">
          <Label>Invite code</Label>
          <H1 style={{ letterSpacing: 6 }}>{g.invite_code}</H1>
          <Button title="Invite friends" onPress={() => shareInvite(g.name, g.invite_code)} />
        </Card>
      ) : null}

      <Row style={{ flexWrap: 'wrap' }}>
        <Chip label={lastShow ? `Last show` : 'Last show'} active={view === 'last'} onPress={() => setView('last')} />
        <Chip label={season ? season.name : 'Season'} active={view === 'season'} onPress={() => setView('season')} />
        <Chip label="All time" active={view === 'all'} onPress={() => setView('all')} />
      </Row>
      {view === 'last' && lastShow ? <P muted>{lastShow.title}</P> : null}
      {hidden.size > 0 ? (
        <Card tone="lock">
          <P>{hidden.size} show{hidden.size > 1 ? 's are' : ' is'} hidden by Spoiler Shield, so the table doesn’t include {hidden.size > 1 ? 'them' : 'it'} yet.</P>
          <Button small variant="secondary" title="Go to results" onPress={() => router.push(`/show/${[...hidden][0]}`)} />
        </Card>
      ) : null}

      {table.length === 0 ? (
        <Empty title="No scores yet" body="Make your picks for the next card — the table fills in once results are confirmed." />
      ) : (
        <Card style={{ gap: 0, paddingVertical: space(1) }}>
          {table.map((r, i) => (
            <Row key={r.userId} style={{ paddingVertical: space(3), borderBottomWidth: i === table.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
              <P style={{ width: 30, fontFamily: font.bodySemi, color: i === 0 ? c.lock : c.muted }}>{i + 1}</P>
              <View style={{ flex: 1 }}>
                <P style={{ fontFamily: r.userId === userId ? font.bodySemi : font.body, color: r.userId === userId ? c.primary : c.text }}>{nameOf(r.userId)}</P>
                <P muted style={{ fontSize: 12 }}>{r.correct} correct · {r.boldCorrect} bold · {r.shows} show{r.shows === 1 ? '' : 's'}</P>
              </View>
              <H2>{r.points}</H2>
            </Row>
          ))}
        </Card>
      )}

      {!isGlobal && group.data ? (
        <>
          <H2>Members</H2>
          <P muted>{group.data.members.map((m) => m.profiles?.display_name).join(', ')}</P>
          <Button title="Leave group" variant="danger" onPress={leave} />
        </>
      ) : null}
    </Screen>
  );
}
