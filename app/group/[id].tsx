import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Platform, Pressable, Share, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useGroup, useLeagueScores, useProfiles, useReveals, useSeasons, useShows } from '@/lib/data';
import { rpc } from '@/lib/api';
import { standings, hiddenShows } from '@/lib/leaderboard';
import { headToHead, rivalries, rivalryLine } from '@/lib/engagement';
import { shareInvite } from '@/lib/invite';
import { Avatar, Button, Card, Display, Empty, ErrorText, Input, Label, LoadError, Loading, P, Pill, Row, Screen, SectionHeader, Segmented, Strong } from '@/components/ui';
import { countdown } from '@/lib/format';
import { inviteUrl } from '@/lib/invite';
import type { ScoreRow, Show } from '@/lib/types';
import { BeltMark } from '@/components/Logo';
import { GroupAwards } from '@/components/GroupAwards';
import { useConfirm } from '@/components/Confirm';
import { peek } from '@/components/CardPeek';
import { useFriendships, useTiers } from '@/lib/social';
import { TierRing } from '@/components/TierRing';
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
  // global table only: everyone, or just you and your friends
  const [who, setWho] = useState<'everyone' | 'friends'>('everyone');
  const friends = useFriendships();
  const confirm = useConfirm();

  const settled = (shows.data ?? []).filter((s) => s.status === 'settled');
  const hidden = hiddenShows(settled, reveals.data ?? new Set(), profile?.spoiler_free !== false);
  const visible = settled.filter((s) => !hidden.has(s.id));
  const lastShow = visible[visible.length - 1];
  const nowIso = new Date().toISOString();
  const season = (seasons.data ?? []).find((s) => s.starts_at <= nowIso && nowIso < s.ends_at) ?? (seasons.data ?? []).slice(-1)[0];

  const fullTable = useMemo(() => standings({
    scores: scores.data ?? [],
    shows: settled,
    hiddenShowIds: hidden,
    onlyShowId: range === 'last' ? lastShow?.id ?? '__none__' : null,
    range: range === 'season' && season ? { from: season.starts_at, to: season.ends_at } : null,
  }), [scores.data, settled, hidden, range, lastShow, season]);
  const circle = useMemo(() => new Set([userId, ...(friends.data?.friends ?? [])]), [userId, friends.data]);
  const table = isGlobal && who === 'friends' ? fullTable.filter((r) => circle.has(r.userId)) : fullTable;

  const ids = isGlobal ? table.slice(0, 100).map((r) => r.userId) : [];
  const globalNames = useProfiles(ids);
  const tiers = useTiers([...table.slice(0, 100).map((r) => r.userId), ...(group.data?.members ?? []).map((m) => m.user_id)]);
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
    if (await confirm({ title: 'Leave group?', message: 'Your past scores stay in the table. You can rejoin with the invite code.', confirmLabel: 'Leave group', danger: true, icon: 'exit-outline' })) await go();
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

      {!isGlobal && g ? <NextCard groupId={g.id} groupName={g.name} code={g.invite_code} members={members} /> : null}
      {!isGlobal && g ? <GroupAwards groupId={g.id} groupName={g.name} scores={scores.data ?? []} shows={shows.data ?? []} hidden={hidden} seasons={seasons.data ?? []} nameOf={nameOf} /> : null}

      <Segmented value={range} onChange={setRange} options={[{ value: 'last', label: 'Last show' }, { value: 'season', label: season?.name ?? 'Season' }, { value: 'all', label: 'All time' }]} />
      {isGlobal ? (
        <Segmented value={who} onChange={setWho} options={[{ value: 'everyone', label: 'Everyone' }, { value: 'friends', label: `You + friends${friends.data ? ` (${friends.data.friends.length})` : ''}` }]} />
      ) : null}
      {isGlobal && who === 'friends' && !friends.data?.friends.length ? (
        <Card style={{ paddingVertical: space(3) }}>
          <Row gap={3}>
            <Ionicons name="person-add-outline" size={18} color={c.primary} />
            <P style={{ flex: 1, fontSize: 14 }}>No friends yet. Tap anyone in the table to see their card and add them.</P>
            <Button small variant="secondary" title="Find people" onPress={() => router.push('/friends')} />
          </Row>
        </Card>
      ) : null}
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
        <Empty icon="podium-outline" title="No scores yet" body="Make your picks for the next card. The table fills in once results are confirmed." />
      ) : (
        <Card style={{ gap: 0, padding: 0 }}>
          {table.map((r, i) => {
            const me = r.userId === userId;
            const m = medal(i);
            return (
              <Pressable key={r.userId} onPress={() => peek(r.userId)} accessibilityRole="link" accessibilityLabel={`${nameOf(r.userId)}. Open player card`}>
              <Row gap={3} style={{ paddingHorizontal: space(4), paddingVertical: space(3.25), borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border, backgroundColor: me ? c.primarySoft : undefined }}>
                <View style={{ width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: m ? `${m}26` : 'transparent' }}>
                  <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, color: m ?? c.faint }}>{i + 1}</Text>
                </View>
                <TierRing tier={tiers.get(r.userId)} size={34}><Avatar name={nameOf(r.userId)} size={34} highlight={me} /></TierRing>
                <View style={{ flex: 1, gap: 2 }}>
                  <Strong numberOfLines={1}>{nameOf(r.userId)}{me ? <Text style={{ color: c.muted, fontFamily: font.body }}>  (you)</Text> : null}</Strong>
                  {i === 0 && table.length > 1 && r.points > 0 && who === 'everyone' ? (
                    range === 'last'
                      ? <Pill label="Stole the show" icon="star" color={c.gold} />
                      : <Row gap={1.5}><BeltMark size={11} /><P style={{ fontSize: 12, color: c.gold, fontFamily: font.bodySemi }}>{range === 'season' ? 'Holds the title' : 'All-time leader'}</P></Row>
                  ) : null}
                  <P muted style={{ fontSize: 12.5 }}>{r.correct} correct · {r.boldCorrect} bold · {r.shows} show{r.shows === 1 ? '' : 's'}</P>
                </View>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: r.points < 0 ? c.bad : c.text }}>{r.points}</Text>
              </Row>
              </Pressable>
            );
          })}
        </Card>
      )}

      {!isGlobal && userId && members.length > 1 ? (
        <HeadToHeadSection me={userId} memberIds={members.map((mm) => mm.user_id)} rows={(scores.data ?? []).filter((r) => !hidden.has(r.show_id))} shows={shows.data ?? []} nameOf={nameOf} />
      ) : null}

      {!isGlobal && members.length ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Members" />
          <Row style={{ flexWrap: 'wrap' }} gap={2}>
            {members.map((mm) => (
              <Pressable key={mm.user_id} onPress={() => peek(mm.user_id)} accessibilityRole="link">
              <Row gap={2} style={{ backgroundColor: c.surface, borderRadius: radius.pill, paddingRight: space(3), borderWidth: 1, borderColor: mm.role === 'owner' ? `${c.gold}66` : c.border }}>
                <TierRing tier={tiers.get(mm.user_id)} size={28}><Avatar name={mm.profiles?.display_name ?? '?'} size={28} /></TierRing>
                <P style={{ fontSize: 13 }}>{mm.profiles?.display_name}</P>
                {mm.role === 'owner' ? <Ionicons name="star" size={12} color={c.gold} /> : null}
              </Row>
              </Pressable>
            ))}
          </Row>
          {members.find((mm) => mm.role === 'owner') ? <P faint style={{ fontSize: 12.5 }}>★ Host: {members.find((mm) => mm.role === 'owner')?.profiles?.display_name}</P> : null}
          {g && members.some((mm) => mm.user_id === userId && mm.role === 'owner') ? <HostTools group={g} members={members} me={userId!} /> : null}
          <Button title="Leave group" variant="ghost" small onPress={leave} />
        </View>
      ) : null}
    </Screen>
  );
}

type Member = { user_id: string; role: string; profiles: { id: string; display_name: string } | null };

/** The next card: who in the group has picked (counts only — picks stay secret until the bell). */
function NextCard({ groupId, groupName, code, members }: { groupId: string; groupName: string; code: string; members: Member[] }) {
  const shows = useShows();
  const next = (shows.data ?? []).find((s: Show) => s.status === 'published' && Date.parse(s.locks_at) > Date.now());
  const questions = useQuery({ queryKey: ['qcount', next?.id], enabled: !!next, queryFn: async () => (await supabase.from('questions').select('id', { count: 'exact', head: true }).eq('show_id', next!.id).eq('status', 'open')).count ?? 0 });
  const progress = useQuery({ queryKey: ['progress', groupId, next?.id], enabled: !!next, refetchInterval: 60_000, queryFn: () => rpc<{ user_id: string; picks: number; has_lock: boolean; confirmed: boolean }[]>('group_pick_progress', { p_group: groupId, p_show: next!.id }) });
  if (!next) return null;
  const total = questions.data ?? 0;
  const rows = progress.data ?? [];
  const done = rows.filter((r) => r.confirmed || (total > 0 && r.picks >= total)).length;
  const nameOf = (uid: string) => members.find((m) => m.user_id === uid)?.profiles?.display_name ?? 'Someone';
  async function nudge() {
    const text = `${next!.title} locks in ${countdown(next!.locks_at)} - ${members.length - done} of us still to pick in ${groupName}. ${inviteUrl(code).replace(/\/join\/.*/, '')}`;
    if (Platform.OS === 'web') {
      const nav = navigator as Navigator & { share?: (d: object) => Promise<void> };
      if (nav.share) await nav.share({ text }).catch(() => {}); else await nav.clipboard?.writeText(text);
    } else await Share.share({ message: text });
  }
  return (
    <View style={{ gap: space(3) }}>
      <SectionHeader title="Next card" action={<Button small variant="ghost" icon="megaphone-outline" title="Nudge" onPress={nudge} />} />
      <Card onPress={() => router.push(`/show/${next.id}`)} style={{ gap: space(3) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Strong style={{ fontSize: 16, flex: 1 }}>{next.title}</Strong>
          <Pill label={`Locks in ${countdown(next.locks_at)}`} icon="time-outline" color={c.primary} />
        </Row>
        <P muted style={{ fontSize: 13 }}>{done} of {members.length} ready</P>
        {rows.sort((a, b) => b.picks - a.picks).map((r) => (
          <Row key={r.user_id} gap={3}>
            <Avatar name={nameOf(r.user_id)} size={28} />
            <P style={{ flex: 1, fontSize: 14 }}>{nameOf(r.user_id)}</P>
            {r.has_lock ? <Ionicons name="lock-closed" size={13} color={c.gold} /> : null}
            <P style={{ fontSize: 13, color: r.confirmed ? c.good : total && r.picks >= total ? c.text : r.picks ? c.text : c.faint }}>{r.confirmed ? '✓ confirmed' : total && r.picks >= total ? 'all picked' : r.picks ? (total ? `${r.picks}/${total}` : `${r.picks} pick${r.picks === 1 ? '' : 's'}`) : 'not started'}</P>
          </Row>
        ))}
      </Card>
    </View>
  );
}

/** Host only: rename, new invite code, remove members, hand over, delete. */
function HostTools({ group, members, me }: { group: { id: string; name: string; invite_code: string }; members: Member[]; me: string }) {
  const qc = useQueryClient();
  const [name, setName] = useState(group.name);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['group', group.id] }), qc.invalidateQueries({ queryKey: ['groups'] })]);
  const ask = useConfirm();
  const confirm = (msg: string) => ask({ title: 'Are you sure?', message: msg, confirmLabel: 'Yes, do it', danger: true });
  async function act(label: string, fn: () => Promise<unknown>, question?: string) {
    if (question && !(await confirm(question))) return;
    setBusy(label); setError(null);
    try { await fn(); await refresh(); } catch (e) { setError(e); } finally { setBusy(null); }
  }
  return (
    <Card tone="gold" style={{ gap: space(3) }}>
      <Row gap={2}><Ionicons name="star" size={16} color={c.gold} /><Label color={c.gold}>Host tools</Label></Row>
      <Input label="Group name" value={name} onChangeText={setName} maxLength={40} />
      <Button small variant="secondary" title="Rename" loading={busy === 'rename'} disabled={!name.trim() || name.trim() === group.name} onPress={() => act('rename', () => rpc('rename_group', { p_group: group.id, p_name: name }))} />
      <Button small variant="secondary" icon="refresh" title="New invite code (old one stops working)" loading={busy === 'code'} onPress={() => act('code', () => rpc('reset_invite_code', { p_group: group.id }), 'Make a new invite code? Links already shared will stop working.')} />
      {members.filter((m) => m.user_id !== me).map((m) => (
        <Row key={m.user_id} gap={2}>
          <Avatar name={m.profiles?.display_name ?? '?'} size={28} />
          <P style={{ flex: 1, fontSize: 14 }}>{m.profiles?.display_name}</P>
          <Button small variant="ghost" title="Make host" onPress={() => act(`host-${m.user_id}`, () => rpc('make_host', { p_group: group.id, p_user: m.user_id }), `Make ${m.profiles?.display_name} the host? You'll become a normal member.`)} />
          <Button small variant="danger" title="Remove" onPress={() => act(`rm-${m.user_id}`, () => rpc('remove_member', { p_group: group.id, p_user: m.user_id }), `Remove ${m.profiles?.display_name} from ${group.name}?`)} />
        </Row>
      ))}
      <Button small variant="danger" icon="trash-outline" title="Delete group" loading={busy === 'delete'} onPress={() => act('delete', async () => { await rpc('delete_group', { p_group: group.id }); router.replace('/groups'); }, `Delete ${group.name} for everyone? Picks and personal scores are kept.`)} />
      <ErrorText error={error} />
    </Card>
  );
}

/**
 * This week's head-to-head (everyone is paired up, a new opponent each week) plus your record
 * against each member over every show you've both played. One section, no repeats.
 */
function HeadToHeadSection({ me, memberIds, rows, shows, nameOf }: { me: string; memberIds: string[]; rows: ScoreRow[]; shows: Show[]; nameOf: (id: string) => string }) {
  const h = headToHead(me, memberIds, rows, shows, new Date());
  const rv = rivalries(me, rows);
  const tiers = useTiers(rv.map((r) => r.userId));
  const opp = h.opponent;
  const lead = h.me === h.them ? c.muted : h.me > h.them ? c.good : c.bad;
  return (
    <View style={{ gap: space(3) }}>
      <SectionHeader title="Head-to-head" action={<P muted style={{ fontSize: 13 }}>Weeks {h.record.wins}–{h.record.losses}{h.record.draws ? `–${h.record.draws}` : ''}</P>} />
      <Card style={{ gap: space(3) }}>
        <Label>This week</Label>
        {opp ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ alignItems: 'center', flex: 1, gap: 4 }}>
              <Avatar name={nameOf(me)} size={40} highlight />
              <Strong numberOfLines={1}>You</Strong>
            </View>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 34, color: lead }}>{h.me}<Text style={{ color: c.faint }}> – </Text>{h.them}</Text>
              <P faint style={{ fontSize: 11.5 }}>points this week</P>
            </View>
            <View style={{ alignItems: 'center', flex: 1, gap: 4 }}>
              <Avatar name={nameOf(opp)} size={40} />
              <Strong numberOfLines={1}>{nameOf(opp)}</Strong>
            </View>
          </Row>
        ) : (
          <P muted>You sit this week out (odd number in the group). Back next week.</P>
        )}
        <P faint style={{ fontSize: 12.5 }}>Everyone gets a new opponent each Monday. Most points across the week’s shows wins.</P>
      </Card>
      {rv.length ? (
        <Card style={{ gap: 0, padding: 0 }}>
          {rv.map((r, i) => {
            const name = nameOf(r.userId);
            const color = r.wins > r.losses ? c.good : r.losses > r.wins ? c.bad : c.muted;
            return (
              <Row key={r.userId} gap={3} style={{ paddingHorizontal: space(4), paddingVertical: space(3), borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                <TierRing tier={tiers.get(r.userId)} size={28}><Avatar name={name} size={28} /></TierRing>
                <P style={{ flex: 1, fontSize: 14 }}>{rivalryLine(r, name)}</P>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 17, color }}>{r.wins}–{r.losses}{r.draws ? `–${r.draws}` : ''}</Text>
              </Row>
            );
          })}
        </Card>
      ) : null}
    </View>
  );
}
