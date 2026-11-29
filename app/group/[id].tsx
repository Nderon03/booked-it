import React, { useMemo, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useGroup, useLeagueScores, useProfiles, useReveals, useSeasons, useShows } from '@/lib/data';
import { rpc } from '@/lib/api';
import { standings, hiddenShows } from '@/lib/leaderboard';
import { shareInvite } from '@/lib/invite';
import { Avatar, Button, Card, Display, Empty, Label, LoadError, Loading, P, Pill, Row, Screen, Segmented, Strong } from '@/components/ui';
import { BeltMark } from '@/components/Logo';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

type Range = 'last' | 'season' | 'all';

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
  const [range, setRange] = useState<Range>('season');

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
    onlyShowId: range === 'last' ? lastShow?.id ?? '__none__' : null,
    range: range === 'season' && season ? { from: season.starts_at, to: season.ends_at } : null,
  }), [scores.data, settled, hidden, range, lastShow, season]);

  const ids = isGlobal ? table.slice(0, 100).map((r) => r.userId) : [];
  const globalNames = useProfiles(ids);
  const nameOf = (uid: string) =>
    isGlobal ? globalNames.data?.get(uid)?.display_name ?? '…' : group.data?.members.find((m) => m.user_id === uid)?.profiles?.display_name ?? 'Former member';

  if ((!isGlobal && group.isLoading) || scores.isLoading) return <Loading />;
  if (group.isError || scores.isError) return <LoadError error={group.error ?? scores.error} onRetry={() => { group.refetch(); scores.refetch(); }} />;
  const g = group.data?.group;
  const members = group.data?.members ?? [];

  async function leave() {
    const go = async () => {
      await rpc('leave_group', { p_group: id });
      await qc.invalidateQueries({ queryKey: ['groups'] });
      router.back();
    };
    if (Platform.OS === 'web') { if (window.confirm('Leave this group? Your past scores stay in the table.')) await go(); }
    else Alert.alert('Leave group?', 'Your past scores stay in the table.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: go }]);
  }

  const medal = (i: number) => (i === 0 ? c.gold : i === 1 ? c.silver : i === 2 ? c.bronze : null);

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      <View style={{ gap: space(1.5) }}>
        <Label color={isGlobal ? c.gold : c.primary}>{isGlobal ? 'Global table' : `${members.length} members`}</Label>
        <Display>{isGlobal ? 'Everyone' : g?.name ?? 'Group'}</Display>
      </View>

      {!isGlobal && g ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) }}>
          <View style={{ flex: 1 }}>
            <Label>Invite code</Label>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, letterSpacing: 5, color: c.text }}>{g.invite_code}</Text>
          </View>
          <Button title="Invite" icon="share-social-outline" onPress={() => shareInvite(g.name, g.invite_code)} />
        </Card>
      ) : null}

      <Segmented value={range} onChange={setRange} options={[{ value: 'last', label: 'Last show' }, { value: 'season', label: season?.name ?? 'Season' }, { value: 'all', label: 'All time' }]} />
      {range === 'last' && lastShow ? <P muted style={{ fontSize: 13, marginTop: -space(2) }}>{lastShow.title}</P> : null}

      {hidden.size > 0 ? (
        <Card tone="gold" style={{ paddingVertical: space(3) }}>
          <Row gap={3}>
            <Ionicons name="eye-off-outline" size={20} color={c.gold} />
            <P style={{ flex: 1, fontSize: 14 }}>{hidden.size} show{hidden.size > 1 ? 's' : ''} hidden by Spoiler Shield, so {hidden.size > 1 ? 'they’re' : 'it’s'} not in the table yet.</P>
            <Button small variant="secondary" title="Reveal" onPress={() => router.push(`/show/${[...hidden][0]}`)} />
          </Row>
        </Card>
      ) : null}

      {table.length === 0 ? (
        <Empty icon="podium-outline" title="No scores yet" body="Make your picks for the next card — the table fills in once results are confirmed." />
      ) : (
        <Card style={{ gap: 0, padding: 0 }}>
          {table.map((r, i) => {
            const me = r.userId === userId;
            const m = medal(i);
            return (
              <Row key={r.userId} gap={3} style={{ paddingHorizontal: space(4), paddingVertical: space(3.25), borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border, backgroundColor: me ? c.primarySoft : undefined }}>
                <View style={{ width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: m ? `${m}26` : 'transparent' }}>
                  <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, color: m ?? c.faint }}>{i + 1}</Text>
                </View>
                <Avatar name={nameOf(r.userId)} size={34} highlight={me} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Strong numberOfLines={1}>{nameOf(r.userId)}{me ? <Text style={{ color: c.muted, fontFamily: font.body }}>  (you)</Text> : null}</Strong>
                  {i === 0 && table.length > 1 && r.points > 0 ? (
                    range === 'last'
                      ? <Pill label="Stole the show" icon="star" color={c.gold} />
                      : <Row gap={1.5}><BeltMark size={11} /><P style={{ fontSize: 12, color: c.gold, fontFamily: font.bodySemi }}>{range === 'season' ? 'Holds the title' : 'All-time leader'}</P></Row>
                  ) : null}
                  <P muted style={{ fontSize: 12.5 }}>{r.correct} correct · {r.boldCorrect} bold · {r.shows} show{r.shows === 1 ? '' : 's'}</P>
                </View>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: r.points < 0 ? c.bad : c.text }}>{r.points}</Text>
              </Row>
            );
          })}
        </Card>
      )}

      {!isGlobal && members.length ? (
        <View style={{ gap: space(3) }}>
          <Label>Members</Label>
          <Row style={{ flexWrap: 'wrap' }} gap={2}>
            {members.map((mm) => (
              <Row key={mm.user_id} gap={2} style={{ backgroundColor: c.surface, borderRadius: radius.pill, paddingRight: space(3), borderWidth: 1, borderColor: c.border }}>
                <Avatar name={mm.profiles?.display_name ?? '?'} size={28} />
                <P style={{ fontSize: 13 }}>{mm.profiles?.display_name}</P>
              </Row>
            ))}
          </Row>
          <Button title="Leave group" variant="ghost" small onPress={leave} />
        </View>
      ) : null}
    </Screen>
  );
}
