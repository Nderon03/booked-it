/**
 * Friends: find people by username or name, answer requests, see your friends and how you stack
 * up against them. Tap anyone for their player card.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { lookFor } from '@/lib/cosmetics';
import { levelFor, statsFor } from '@/lib/progress';
import { useFindPlayers, useFriendAction, useFriendships, usePlayers, useVisibleGlobalScores, type PlayerProfile } from '@/lib/social';
import { PlayerAvatar } from '@/components/PlayerCard';
import { TierPip } from '@/components/TierRing';
import { tierFor } from '@/components/TierFrame';
import { Button, Card, Empty, ErrorText, Input, LoadError, Loading, P, Row, Screen, SectionHeader, Strong } from '@/components/ui';
import { peek } from '@/components/CardPeek';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

export default function Friends() {
  const { userId, profile } = useAuth();
  const fs = useFriendships();
  const act = useFriendAction();
  const [term, setTerm] = useState('');
  const found = useFindPlayers(term);
  const { rows } = useVisibleGlobalScores();
  const f = fs.data ?? { friends: [], incoming: [], outgoing: [] };
  const players = usePlayers([...f.friends, ...f.incoming, ...f.outgoing]);
  const levelOf = useMemo(() => (id: string) => levelFor(statsFor(id, rows).xp).level, [rows]);
  // you and your friends, all-time points
  const table = useMemo(() => {
    if (!userId) return [];
    return [userId, ...f.friends]
      .map((id) => ({ id, ...statsFor(id, rows) }))
      .filter((r) => r.shows > 0)
      .sort((a, b) => b.points - a.points);
  }, [userId, f.friends, rows]);

  if (fs.isLoading) return <Loading />;
  if (fs.isError) return <LoadError error={fs.error} onRetry={() => fs.refetch()} />;
  const status = (id: string) => (f.friends.includes(id) ? 'friends' : f.outgoing.includes(id) ? 'requested' : f.incoming.includes(id) ? 'incoming' : null);
  const nameOf = (id: string) => (id === userId ? profile?.display_name ?? 'You' : players.data?.get(id)?.display_name ?? '…');

  const person = (id: string, right: React.ReactNode, sub?: string, p?: PlayerProfile) => {
    const pl = p ?? players.data?.get(id);
    const lvl = levelOf(id);
    return (
      <Row key={id} gap={3} style={{ paddingVertical: space(2.5) }}>
        <Pressable onPress={() => router.push(`/player/${id}`)} accessibilityRole="link" accessibilityLabel={`${pl?.display_name ?? 'Player'}. Open card`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <PlayerAvatar name={pl?.display_name ?? '?'} look={lookFor(pl, lvl)} level={lvl} size={38} />
          <View style={{ flex: 1 }}>
            <Strong numberOfLines={1}>{pl?.display_name ?? '…'}</Strong>
            <P muted style={{ fontSize: 12 }} numberOfLines={1}>{sub ?? (pl?.username ? `@${pl.username} · Lvl ${lvl}` : `Lvl ${lvl}`)}</P>
          </View>
        </Pressable>
        {right}
      </Row>
    );
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Friends' }} />

      <View style={{ gap: space(2) }}>
        <Input value={term} onChangeText={setTerm} placeholder="Find someone by username or name" autoCapitalize="none" autoCorrect={false} />
        {term.trim().length >= 2 ? (
          <Card style={{ paddingVertical: space(1) }}>
            {found.isLoading ? <Loading /> : (found.data ?? []).length === 0 ? <P muted style={{ fontSize: 13, paddingVertical: space(2) }}>Nobody by that name yet.</P> : (found.data ?? []).map((p) => {
              const st = status(p.id);
              return person(p.id, (
                st === 'friends' ? <Row gap={1}><Ionicons name="checkmark-circle" size={16} color={c.good} /><P style={{ fontSize: 13, color: c.good }}>Friends</P></Row>
                : st === 'requested' ? <P muted style={{ fontSize: 13 }}>Requested</P>
                : <Button small title={st === 'incoming' ? 'Accept' : 'Add'} icon="person-add-outline" loading={act.isPending && act.variables?.user === p.id} onPress={() => act.mutate({ action: st === 'incoming' ? 'accept' : 'request', user: p.id })} />
              ), undefined, p);
            })}
          </Card>
        ) : null}
        <ErrorText error={act.error} />
      </View>

      {f.incoming.length ? (
        <View style={{ gap: space(2) }}>
          <SectionHeader title="Requests" action={<View style={{ backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: 8 }}><P style={{ fontSize: 12, color: '#fff' }}>{f.incoming.length}</P></View>} />
          <Card style={{ paddingVertical: space(1) }}>
            {f.incoming.map((id) => person(id, (
              <Row gap={2}>
                <Button small title="Accept" onPress={() => act.mutate({ action: 'accept', user: id })} />
                <Pressable onPress={() => act.mutate({ action: 'decline', user: id })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Decline"><Ionicons name="close" size={20} color={c.muted} /></Pressable>
              </Row>
            ), 'wants to be friends'))}
          </Card>
        </View>
      ) : null}

      <View style={{ gap: space(2) }}>
        <SectionHeader title="Friends" action={<P faint style={{ fontSize: 12 }}>{f.friends.length}</P>} />
        {f.friends.length === 0 ? (
          <Empty icon="people-outline" title="No friends yet" body="Search for someone above, or tap a name on any leaderboard and hit Add friend." />
        ) : (
          <Card style={{ paddingVertical: space(1) }}>
            {f.friends.map((id) => person(id, <Ionicons name="chevron-forward" size={16} color={c.faint} />))}
          </Card>
        )}
      </View>

      {f.friends.length && table.length > 1 ? (
        <View style={{ gap: space(2) }}>
          <SectionHeader title="You and your friends · all time" />
          <Card style={{ padding: 0, gap: 0 }}>
            {table.map((r, i) => (
              <Pressable key={r.id} onPress={() => peek(r.id)} accessibilityRole="link">
                <Row gap={3} style={{ paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: i ? 1 : 0, borderTopColor: c.border, backgroundColor: r.id === userId ? c.primarySoft : undefined }}>
                  <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, color: i === 0 ? c.gold : c.faint, width: 22 }}>{i + 1}</Text>
                  <TierPip tier={tierFor(levelOf(r.id))} />
                  <Strong style={{ flex: 1 }} numberOfLines={1}>{nameOf(r.id)}{r.id === userId ? <Text style={{ color: c.muted, fontFamily: font.body }}>  (you)</Text> : null}</Strong>
                  <P muted style={{ fontSize: 12.5 }}>{Math.round(r.accuracy * 100)}%</P>
                  <Text style={{ fontFamily: font.displayHeavy, fontSize: 22, color: c.text, minWidth: 48, textAlign: 'right' }}>{r.points}</Text>
                </Row>
              </Pressable>
            ))}
          </Card>
        </View>
      ) : null}

      {f.outgoing.length ? (
        <View style={{ gap: space(2) }}>
          <SectionHeader title="Sent" />
          <Card style={{ paddingVertical: space(1) }}>
            {f.outgoing.map((id) => person(id, <Pressable onPress={() => act.mutate({ action: 'remove', user: id })} hitSlop={8} accessibilityRole="button"><P muted style={{ fontSize: 13 }}>Cancel</P></Pressable>, 'waiting for them to accept'))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
