import React, { useEffect, useState } from 'react';
import { Animated, Platform, RefreshControl, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { rpc } from '@/lib/api';
import { standings } from '@/lib/leaderboard';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useGroup, useLeagueScores, useMyGroups, useMyPicks, useMyProgress, useQuestions, useReveals, useShows } from '@/lib/data';
import { blinderOfTheWeek, weeklyStreak } from '@/lib/engagement';
import { useDeepCutToday } from '@/deepcut/api';
import { Intro } from '@/components/Intro';
import { supabase } from '@/lib/supabase';
import { hiddenShows } from '@/lib/leaderboard';
import { levelFor, statsFor } from '@/lib/progress';
import { LadderBar } from '@/components/Ladder';
import { Avatar, Input, LoadError, Slant } from '@/components/ui';
import { Button, Card, Disclaimer, Display, Empty, Label, Loading, P, Pill, ProgressBar, Row, Screen, SectionHeader, Strong } from '@/components/ui';
import { countdown, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type Show } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { brandColor, c, font, radius, space, scheme, brandFill } from '@/theme/tokens';
import { PosterBackdrop } from '@/components/Broadcast';
import { EventBackdrop } from '@/components/EventBackdrop';
import { eventTheme } from '@/lib/eventTheme';
import { ResultsReveal } from '@/components/ResultsReveal';
import { YourWeekHere } from '@/components/YourWeekHere';
import { UnlockMoment } from '@/components/UnlockMoment';
import { WeekWin } from '@/components/WeekWin';
import { Battles } from '@/components/Battles';
import { BlitzPromo } from '@/blitz/BlitzPromo';
import { onAir, type OnAirPhase } from '@/lib/onair';
import { isBooker } from '@/lib/booker';
import { BookerCard } from '@/components/BookerCard';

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

  // Booker cards have their own card (BookerCard), not a place in the show lists
  const all = (shows.data ?? []).filter((s) => !isBooker(s));
  const open = all.filter((s) => s.status === 'published' && Date.parse(s.locks_at) > now);
  const air = onAir(all, now);
  // other locked shows still waiting on results (the on-air one has its own poster)
  const live = all.filter((s) => s.status === 'published' && Date.parse(s.locks_at) <= now && s.id !== air?.show.id);
  const done = all.filter((s) => s.status === 'settled').reverse().slice(0, 12);
  // auto-created shows with no card yet: shown so you know what's coming
  const soon = all.filter((s) => s.status === 'draft' && s.auto_managed && Date.parse(s.starts_at) > now).slice(0, 4);
  const [next, ...later] = open;

  return (
    <Screen refreshControl={<RefreshControl refreshing={shows.isRefetching} onRefresh={() => { shows.refetch(); }} tintColor={c.primary} />}>
      <UnlockMoment />
      <WeekWin />
      <ResultsReveal />
      {profile && profile.name_set === false ? <PickName /> : <Welcome />}
      <Intro />
      <YourWeekHere />

      {air ? <OnAirCard show={air.show as Show} phase={air.phase} now={now} /> : null}

      {!air && !next && !live.length && !done.length && !soon.length ? (
        <Empty icon="tv-outline" title="No cards yet" body="The next Raw, SmackDown or PLE card shows up here as soon as matches are announced." />
      ) : null}

      {next ? <NextUp show={next} now={now} /> : null}

      <BookerCard now={now} />

      <DeepCutPromo />
      <BlitzPromo />
      <QuickTiles />
      <LevelStrip />
      <Battles />
      {/* loads last, so it sits below the things you came for instead of pushing them down */}
      <BlinderCard />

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
          <P faint style={{ fontSize: 12.5 }}>Cards fill in automatically as WWE announces matches. You’ll get a notification when one is ready.</P>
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
            return <ShowRow key={s.id} show={s} subtitle={hidden ? 'Spoiler Shield on. Tap to reveal' : 'Results in'} right={<Ionicons name={hidden ? 'eye-off-outline' : 'checkmark-circle'} size={20} color={hidden ? c.muted : c.good} />} />;
          })}
        </View>
      ) : null}
      <Disclaimer />
    </Screen>
  );
}

/** The main event: the next card, as a poster — countdown, points up for grabs, your progress, friends who've picked. */
function NextUp({ show, now }: { show: Show; now: number }) {
  const questions = useQuestions(show.id);
  const picks = useMyPicks(show.id);
  const groups = useMyGroups();
  const firstGroup = groups.data?.[0];
  const friends = useQuery({
    queryKey: ['progress', firstGroup?.id, show.id],
    enabled: !!firstGroup,
    queryFn: () => rpc<{ user_id: string; picks: number; has_lock: boolean }[]>('group_pick_progress', { p_group: firstGroup!.id, p_show: show.id }),
  });
  const members = useGroup(firstGroup?.id);
  const open = (questions.data ?? []).filter((q) => q.status === 'open');
  const total = open.length;
  const done = picks.data?.length ?? 0;
  const locked = picks.data?.some((p) => p.is_lock);
  const upFor = open.reduce((sum, q) => sum + Math.max(0, ...q.options.map((o) => o.points)), 0);
  const taped = !!show.taping_starts_at && show.taping_starts_at < show.starts_at;
  const theme = eventTheme(show);
  const color = theme ? theme.accent : brandColor(show.kind);
  const ms = Math.max(0, Date.parse(show.locks_at) - now);
  const parts = [['Days', Math.floor(ms / 86400_000)], ['Hrs', Math.floor((ms % 86400_000) / 3600_000)], ['Mins', Math.floor((ms % 3600_000) / 60_000)]] as const;
  const pickedFriends = (friends.data ?? []).filter((f) => f.picks > 0);
  const nameOf = (uid: string) => members.data?.members.find((m) => m.user_id === uid)?.profiles?.display_name ?? '?';
  return (
    <Card onPress={() => router.push(`/show/${show.id}`)} style={{ gap: space(4), paddingVertical: space(5), backgroundColor: c.panel, borderColor: theme?.prestige === 'mega' ? color : `${color}55`, borderWidth: theme?.prestige === 'mega' ? 2 : undefined }}>
      {theme ? <EventBackdrop theme={theme} /> : <PosterBackdrop color={color} />}
      <Row style={{ justifyContent: 'space-between' }}>
        <Slant color={theme ? color : brandFill(show.kind)} style={{ paddingHorizontal: 8, paddingVertical: 2 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 13, letterSpacing: 1.2, color: show.kind === 'ple' ? '#14151B' : '#fff', textTransform: 'uppercase' }}>Next up · {SHOW_KIND_LABEL[show.kind]}</Text>
        </Slant>
        {taped ? <Pill label="Taped" icon="videocam-outline" color={c.gold} /> : null}
      </Row>
      <View style={{ gap: space(1) }}>
        <Display numberOfLines={2} style={theme?.prestige === 'mega' ? { fontSize: 44, lineHeight: 46, color: scheme === 'light' ? c.text : '#FFF6D8', textShadowColor: scheme === 'light' ? 'transparent' : color, textShadowRadius: 18 } : undefined}>{show.title}</Display>
        {theme ? <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.6, color, textTransform: 'uppercase' }}>{theme.tag}</Text> : null}
        <P muted style={{ fontSize: 13.5 }}>{when(show.starts_at)}</P>
      </View>

      <View style={{ gap: space(1.5) }}>
        <Label>{taped ? 'Picks close in' : 'Bell in'}</Label>
        <Row gap={2}>
          {parts.map(([label, n]) => (
            <View key={label} style={{ flex: 1, backgroundColor: c.panelDeep, borderRadius: 4, borderWidth: 1, borderColor: `${color}44`, paddingVertical: space(2.5), alignItems: 'center' }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 36, lineHeight: 38, color: c.text, textShadowColor: scheme === 'light' ? 'transparent' : color, textShadowRadius: 12 }}>{String(n).padStart(2, '0')}</Text>
              <Label style={{ fontSize: 11 }}>{label}</Label>
            </View>
          ))}
        </Row>
      </View>

      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap', rowGap: space(1.5) }}>
        {upFor > 0 ? <Row gap={1.5}><Ionicons name="trophy-outline" size={15} color={c.gold} /><P style={{ fontSize: 14, color: c.gold }}>Up to {upFor} pts on this card</P></Row> : <P muted style={{ fontSize: 13 }}>Questions appear as matches are confirmed</P>}
        <Row gap={1}>
          <Ionicons name={locked ? 'lock-closed' : 'lock-open-outline'} size={13} color={locked ? c.gold : c.faint} />
          <P style={{ fontSize: 13, color: locked ? c.gold : c.faint }}>{locked ? 'Lock placed' : 'No Lock yet'}</P>
        </Row>
      </Row>

      <View style={{ gap: space(1.5) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Strong style={{ fontSize: 13 }}>{done}/{total || '–'} picked</Strong>
          {total && done >= total ? <P style={{ fontSize: 13, color: c.good }}>✓ All set</P> : null}
        </Row>
        <ProgressBar value={total ? done / total : 0} color={total && done >= total ? c.good : c.primary} />
      </View>

      {firstGroup && pickedFriends.length ? (
        <Row gap={2}>
          <Row gap={0}>
            {pickedFriends.slice(0, 5).map((f, i) => (
              <View key={f.user_id} style={{ marginLeft: i ? -8 : 0 }}>
                <Avatar name={nameOf(f.user_id)} size={26} />
              </View>
            ))}
          </Row>
          <P muted style={{ fontSize: 13, flex: 1 }}>{pickedFriends.length} in {firstGroup.name} {pickedFriends.length === 1 ? 'has' : 'have'} picked</P>
        </Row>
      ) : null}

      <Button title={done === 0 ? 'Make your picks' : done < total ? 'Finish your picks' : 'Review your card'} icon="arrow-forward" onPress={() => router.push(`/show/${show.id}`)} />
    </Card>
  );
}

/** "Welcome back" — who you are, your level and streak at a glance. */
function Welcome() {
  const { profile, userId } = useAuth();
  const global = useLeagueScores('global');
  const shows = useShows();
  const reveals = useReveals();
  const hidden = hiddenShows(shows.data ?? [], reveals.data ?? new Set(), profile?.spoiler_free !== false);
  const visible = (global.data ?? []).filter((r) => !hidden.has(r.show_id));
  const level = levelFor(statsFor(userId ?? '', visible).xp);
  const streak = weeklyStreak(userId ?? '', visible, shows.data ?? [], new Date());
  if (!profile) return null;
  return (
    <Row gap={3}>
      <Avatar name={profile.display_name} size={46} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: c.text }} numberOfLines={1}>Welcome back, {profile.display_name}</Text>
        <Row gap={2} style={{ flexWrap: 'wrap' }}>
          <Pill label={`Lv ${level.level} · ${level.title}`} icon="ribbon-outline" color={c.gold} />
          {streak.current > 0 ? <Pill label={`${streak.current}-week streak`} icon="flame" color={c.primary} /> : null}
        </Row>
      </View>
    </Row>
  );
}

/** Quick doors: groups, your rank, your history. */
/** Today's DEEP CUT: how far you've got, or a nudge to play. */
function DeepCutPromo() {
  const today = useDeepCutToday();
  const qs = today.data?.questions ?? [];
  if (!qs.length) return null;
  const done = qs.filter((q) => q.mine).length;
  const points = qs.reduce((n, q) => n + (q.mine?.points ?? 0), 0);
  const finished = done === qs.length;
  return (
    <Card onPress={() => router.push('/deep-cut')} style={{ padding: space(4), gap: space(2), borderColor: 'rgba(168,139,250,0.35)' }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={2}>
          <Ionicons name="diamond" size={16} color={c.futures} />
          <Label color={c.futures}>Daily trivia</Label>
        </Row>
        <Label>{today.data?.players ?? 0} playing today</Label>
      </Row>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: c.text, letterSpacing: 0.6 }}>DEEP CUT</Text>
          <P muted style={{ fontSize: 13.5 }}>{finished ? `Done today · ${points} pts. See how you ranked` : done ? `${done} of ${qs.length} answered · ${points} pts so far` : '7 questions. Name the answer nobody else will.'}</P>
        </View>
        {finished ? <Ionicons name="checkmark-circle" size={22} color={c.good} accessibilityLabel="Done today" /> : <Ionicons name="chevron-forward" size={20} color={c.muted} />}
      </Row>
      {done && !finished ? <ProgressBar value={done / qs.length} color={c.futures} /> : null}
    </Card>
  );
}

/** Blinder of the Week: the rarest correct call anyone made in the last 7 days. */
function BlinderCard() {
  const global = useLeagueScores('global');
  const shows = useShows();
  const reveals = useReveals();
  const { profile } = useAuth();
  const best = React.useMemo(() => {
    const hidden = hiddenShows(shows.data ?? [], reveals.data ?? new Set(), profile?.spoiler_free !== false);
    return blinderOfTheWeek(global.data ?? [], shows.data ?? [], hidden, new Date());
  }, [global.data, shows.data, reveals.data, profile?.spoiler_free]);
  const qs = useQuestions(best?.showId);
  const who = useQuery({ queryKey: ['name', best?.userId], enabled: !!best, queryFn: async () => (await supabase.from('profiles').select('display_name').eq('id', best!.userId).single()).data?.display_name as string | undefined });
  if (!best) return null;
  const q = qs.data?.find((x) => x.id === best.questionId);
  const o = q?.options.find((x) => x.id === best.optionId);
  const show = shows.data?.find((x) => x.id === best.showId);
  if (!q || !o || !who.data) return null;
  return (
    <Card onPress={() => router.push(`/show/${best.showId}`)} tone="gold" style={{ padding: space(4), gap: space(2) }}>
      <Row gap={2}>
        <Ionicons name="flash" size={15} color={c.gold} />
        <Label color={c.gold}>Blinder of the week</Label>
      </Row>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 22, color: c.text, textTransform: 'uppercase' }} numberOfLines={2}>{who.data} called {o.label}</Text>
      <P muted style={{ fontSize: 13.5 }} numberOfLines={2}>{q.prompt} · {show?.title} · only {Math.max(1, Math.round(best.share * 100))}% saw it coming · +{best.points}</P>
    </Card>
  );
}

function QuickTiles() {
  const { userId } = useAuth();
  const groups = useMyGroups();
  const global = useLeagueScores('global');
  const shows = useShows();
  const settled = (shows.data ?? []).filter((s) => s.status === 'settled');
  const table = standings({ scores: global.data ?? [], shows: settled, hiddenShowIds: new Set() });
  const rank = table.findIndex((r) => r.userId === userId) + 1;
  const tiles: [React.ComponentProps<typeof Ionicons>['name'], string, string, () => void][] = [
    ['people', `${groups.data?.length ?? 0}`, (groups.data?.length ?? 0) === 1 ? 'Group' : 'Groups', () => router.push('/groups')],
    ['podium', rank ? `#${rank}` : '–', 'Global rank', () => router.push('/group/global')],
    ['time', 'History', 'Every card', () => router.push('/history')],
  ];
  return (
    <Row gap={2}>
      {tiles.map(([icon, big, small, go]) => (
        <View key={small} style={{ flex: 1 }}>
          <Card onPress={go} style={{ gap: 2, padding: space(3), alignItems: 'flex-start' }}>
            <Ionicons name={icon} size={18} color={c.primary} />
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 22, color: c.text }} numberOfLines={1}>{big}</Text>
            <Label style={{ fontSize: 11 }}>{small}</Label>
          </Card>
        </View>
      ))}
    </Row>
  );
}

/** The show that's on right now: a LIVE poster that leads the home screen. */
function OnAirCard({ show, phase, now }: { show: Show; phase: OnAirPhase; now: number }) {
  const picks = useMyPicks(show.id);
  const questions = useQuestions(show.id);
  const pulse = React.useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (phase !== 'live') return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.25, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [phase, pulse]);
  const theme = eventTheme(show);
  const color = brandColor(show.kind);
  const mine = picks.data ?? [];
  const total = (questions.data ?? []).filter((q) => q.status !== 'void').length;
  const lock = mine.find((p) => p.is_lock);
  const lockQ = lock && questions.data?.find((q) => q.id === lock.question_id);
  const lockLabel = lockQ?.options.find((o) => o.id === lock?.option_id)?.label;
  const tag = phase === 'live' ? 'LIVE NOW' : phase === 'starting' ? `BELL IN ${countdown(show.starts_at, now)}` : 'RESULTS COMING IN';
  const body = phase === 'results'
    ? 'The show’s over. Points land once the results are confirmed.'
    : mine.length ? `Your ${mine.length} of ${total} picks are in.${lockLabel ? ` Lock on ${lockLabel}.` : ''}` : 'You didn’t make picks for this one. Follow along anyway.';
  return (
    <Card onPress={() => router.push(`/show/${show.id}`)} style={{ gap: space(3), paddingVertical: space(5), backgroundColor: c.panel, borderColor: `${c.primary}88` }}>
      {theme ? <EventBackdrop theme={theme} /> : <PosterBackdrop color={color} />}
      <Row gap={2}>
        <Animated.View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary, opacity: phase === 'live' ? pulse : 1 }} />
        <Slant color={c.fill} style={{ paddingHorizontal: 8, paddingVertical: 2 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 14, letterSpacing: 1.4, color: '#fff' }}>{tag}</Text>
        </Slant>
      </Row>
      <Display numberOfLines={2}>{show.title}</Display>
      <P muted style={{ fontSize: 14 }}>{body}</P>
      <Button title={phase === 'results' ? 'See the card' : 'Follow live results'} icon={phase === 'results' ? 'list' : 'radio'} onPress={() => router.push(`/show/${show.id}`)} />
    </Card>
  );
}

function ShowRow({ show, subtitle, right }: { show: Show; subtitle?: string; right?: React.ReactNode }) {
  const theme = eventTheme(show);
  return (
    <Card stripe={theme ? theme.accent : brandColor(show.kind)} onPress={() => router.push(`/show/${show.id}`)} style={{ paddingVertical: space(3.5), overflow: 'hidden', borderColor: theme?.prestige === 'mega' ? theme.accent : undefined }}>
      {theme ? <EventBackdrop theme={theme} style={{ opacity: theme.prestige === 'ple' ? 0.55 : 0.8 }} /> : null}
      <Row style={{ justifyContent: 'space-between' }} gap={3}>
        <View style={{ flex: 1, gap: 2 }}>
          <Label color={theme ? theme.accent : brandColor(show.kind)}>{theme ? `${SHOW_KIND_LABEL[show.kind]} · ${theme.tag}` : SHOW_KIND_LABEL[show.kind]}</Label>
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
          <P style={{ fontSize: 13, color: c.gold }}>{streak.current}-week streak{streak.playedThisWeek ? '' : ', play a card this week to keep it'}</P>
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
