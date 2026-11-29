import React, { useEffect, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLeagueScores, useMyPicks, useMyProgress, useQuestions, useReveals, useShows } from '@/lib/data';
import { weeklyStreak } from '@/lib/engagement';
import { Intro } from '@/components/Intro';
import { supabase } from '@/lib/supabase';
import { hiddenShows } from '@/lib/leaderboard';
import { levelFor, statsFor } from '@/lib/progress';
import { LadderBar } from '@/components/Ladder';
import { Input, LoadError } from '@/components/ui';
import { Button, Card, Disclaimer, Display, Empty, Label, Loading, P, Pill, ProgressBar, Row, Screen, SectionHeader, Strong } from '@/components/ui';
import { countdown, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type Show } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { brandColor, c, space } from '@/theme/tokens';

export default function Shows() {
  const shows = useShows();
  const reveals = useReveals();
  const { profile } = useAuth();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (shows.isLoading) return <Loading />;
  if (shows.isError) return <LoadError error={shows.error} onRetry={() => shows.refetch()} />;

  const all = shows.data ?? [];
  const open = all.filter((s) => s.status === 'published' && Date.parse(s.locks_at) > now);
  const live = all.filter((s) => s.status === 'published' && Date.parse(s.locks_at) <= now);
  const done = all.filter((s) => s.status === 'settled').reverse().slice(0, 12);
  // auto-created shows with no card yet: shown so you know what's coming
  const soon = all.filter((s) => s.status === 'draft' && s.auto_managed && Date.parse(s.starts_at) > now).slice(0, 4);
  const [next, ...later] = open;

  return (
    <Screen refreshControl={<RefreshControl refreshing={shows.isRefetching} onRefresh={() => { shows.refetch(); }} tintColor={c.primary} />}>
      {profile && profile.name_set === false ? <PickName /> : null}
      <Intro />

      {!next && !live.length && !done.length && !soon.length ? (
        <Empty icon="tv-outline" title="No cards yet" body="The next Raw, SmackDown or PLE card shows up here as soon as matches are announced." />
      ) : null}

      {next ? <NextUp show={next} now={now} /> : null}

      <LevelStrip />

      {later.length ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Also open" />
          {later.map((s) => <OpenRow key={s.id} show={s} now={now} />)}
        </View>
      ) : null}

      {soon.length ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Coming up" />
          {soon.map((s) => <ShowRow key={s.id} show={s} subtitle={`${when(s.starts_at)} · card coming soon`} right={<Pill label="Soon" icon="hourglass-outline" color={c.muted} />} />)}
          <P faint style={{ fontSize: 12.5 }}>Cards fill in automatically as WWE announces matches — you’ll get a notification when one is ready.</P>
        </View>
      ) : null}

      {live.length ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Picks locked" />
          {live.map((s) => <ShowRow key={s.id} show={s} subtitle="See how your group picked" right={<Pill label="Locked" icon="lock-closed" color={c.muted} />} />)}
        </View>
      ) : null}

      {done.length ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Results" />
          {done.map((s) => {
            const hidden = profile?.spoiler_free !== false && !reveals.data?.has(s.id);
            return <ShowRow key={s.id} show={s} subtitle={hidden ? 'Spoiler Shield on — tap to reveal' : 'Results in'} right={<Ionicons name={hidden ? 'eye-off-outline' : 'checkmark-circle'} size={20} color={hidden ? c.muted : c.good} />} />;
          })}
        </View>
      ) : null}
      <Disclaimer />
    </Screen>
  );
}

/** The hero: the next card to fill in, with a countdown and your progress. */
function NextUp({ show, now }: { show: Show; now: number }) {
  const questions = useQuestions(show.id);
  const picks = useMyPicks(show.id);
  const total = questions.data?.filter((q) => q.status === 'open').length ?? 0;
  const done = picks.data?.length ?? 0;
  const locked = picks.data?.some((p) => p.is_lock);
  const taped = !!show.taping_starts_at && show.taping_starts_at < show.starts_at;
  const color = brandColor(show.kind);
  return (
    <Card stripe={color} onPress={() => router.push(`/show/${show.id}`)} style={{ gap: space(4), paddingVertical: space(5) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Label color={color}>Next up · {SHOW_KIND_LABEL[show.kind]}</Label>
        {taped ? <Pill label="Taped" icon="videocam-outline" color={c.gold} /> : null}
      </Row>
      <View style={{ gap: space(1.5) }}>
        <Display numberOfLines={2}>{show.title}</Display>
        <P muted>{when(show.starts_at)}</P>
      </View>
      <Row gap={3}>
        <View style={{ flex: 1, gap: space(2) }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Strong style={{ fontSize: 13 }}>{done}/{total || '–'} picked</Strong>
            <Row gap={1}>
              <Ionicons name={locked ? 'lock-closed' : 'lock-open-outline'} size={13} color={locked ? c.gold : c.faint} />
              <P style={{ fontSize: 13, color: locked ? c.gold : c.faint }}>{locked ? 'Lock placed' : 'No Lock yet'}</P>
            </Row>
          </Row>
          <ProgressBar value={total ? done / total : 0} />
        </View>
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pill label={`${taped ? 'Closes' : 'Bell'} in ${countdown(show.locks_at, now)}`} icon="notifications-outline" color={c.primary} />
        <Button small title={done === 0 ? 'Make picks' : done < total ? 'Continue' : 'Review'} icon="arrow-forward" onPress={() => router.push(`/show/${show.id}`)} />
      </Row>
    </Card>
  );
}

function ShowRow({ show, subtitle, right }: { show: Show; subtitle?: string; right?: React.ReactNode }) {
  return (
    <Card stripe={brandColor(show.kind)} onPress={() => router.push(`/show/${show.id}`)} style={{ paddingVertical: space(3.5) }}>
      <Row style={{ justifyContent: 'space-between' }} gap={3}>
        <View style={{ flex: 1, gap: 2 }}>
          <Label color={brandColor(show.kind)}>{SHOW_KIND_LABEL[show.kind]}</Label>
          <Strong style={{ fontSize: 16 }}>{show.title}</Strong>
          <P muted style={{ fontSize: 13 }}>{subtitle ?? when(show.starts_at)}</P>
        </View>
        {right}
      </Row>
    </Card>
  );
}

/** First visit: names come from email addresses ("jdoe84") — ask once for a proper one. */
function PickName() {
  const { profile, refreshProfile, userId } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(n: string) {
    setBusy(true);
    await supabase.from('profiles').update({ display_name: n.trim() || profile!.display_name, name_set: true }).eq('id', userId!);
    setBusy(false);
    refreshProfile();
  }
  return (
    <Card tone="gold" style={{ gap: space(3) }}>
      <Row gap={2}><Ionicons name="mic-outline" size={18} color={c.gold} /><Label color={c.gold}>Your entrance</Label></Row>
      <Strong style={{ fontSize: 17 }}>What should your group call you?</Strong>
      <Input value={name} onChangeText={setName} placeholder={profile?.display_name} maxLength={30} onSubmitEditing={() => save(name)} />
      <Row gap={2}>
        <View style={{ flex: 1 }}><Button title="Save" onPress={() => save(name)} loading={busy} disabled={!name.trim()} /></View>
        <Button variant="ghost" title={`Keep “${profile?.display_name}”`} small onPress={() => save('')} />
      </Row>
    </Card>
  );
}

/** Your level as a ladder lying flat — tap for the full profile. */
function LevelStrip() {
  const { userId, profile } = useAuth();
  const global = useLeagueScores('global');
  const shows = useShows();
  const reveals = useReveals();
  const hidden = hiddenShows(shows.data ?? [], reveals.data ?? new Set(), profile?.spoiler_free !== false);
  const visible = (global.data ?? []).filter((r) => !hidden.has(r.show_id));
  const level = levelFor(statsFor(userId ?? '', visible).xp);
  const streak = weeklyStreak(userId ?? '', visible, shows.data ?? [], new Date());
  return (
    <Card onPress={() => router.push('/me')} style={{ paddingVertical: space(3.5), gap: space(2.5) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={2}>
          <Ionicons name="ribbon-outline" size={16} color={c.gold} />
          <Strong style={{ fontSize: 14 }}>Level {level.level} · {level.title}</Strong>
        </Row>
        <P muted style={{ fontSize: 12.5 }}>{level.next === null ? 'Top of the ladder' : `${level.toNext} XP to the briefcase`}</P>
      </Row>
      <LadderBar rungs={level.rungs} />
      {streak.current > 0 ? (
        <Row gap={1.5}>
          <Ionicons name="flame" size={14} color={c.gold} />
          <P style={{ fontSize: 13, color: c.gold }}>{streak.current}-week streak{streak.playedThisWeek ? '' : ' — play a card this week to keep it'}</P>
        </Row>
      ) : null}
    </Card>
  );
}

/** An open card in the list, with your progress on it. */
function OpenRow({ show, now }: { show: Show; now: number }) {
  const progress = useMyProgress([show.id]);
  const p = progress.data?.get(show.id);
  const sub = p ? (p.total === 0 ? when(show.starts_at) : p.picked >= p.total ? `All ${p.total} picked${p.lock ? ' · Lock placed' : ' · no Lock yet'}` : `${p.picked}/${p.total} picked${p.lock ? ' · Lock placed' : ''}`) : when(show.starts_at);
  return <ShowRow show={show} subtitle={sub} right={<Pill label={countdown(show.locks_at, now)} icon="time-outline" color={c.primary} />} />;
}
