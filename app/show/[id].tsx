import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Celebration } from '@/components/Celebration';
import { bell, lock, tick } from '@/lib/sound';
import { GoldPlate, PosterBackdrop, TaleOfTape } from '@/components/Broadcast';
import { EventBackdrop } from '@/components/EventBackdrop';
import { eventTheme } from '@/lib/eventTheme';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { cardStillFilling } from '@/lib/cardStatus';
import { earlyBonusNow, isBooker } from '@/lib/booker';
import { useAllPicks, useCallSurprise, useClearPick, useConfirmPicks, useMyConfirmation, useGroup, useLeagueScores, useMatches, useMyGroups, useMyPicks, useQuestions, useReveal, useReveals, useShow, useShows, useSubmitPick } from '@/lib/data';
import { lockStreaks } from '@/lib/progress';
import { deriveAnswer, type KnownAnswer } from '@game/derive.ts';
import { rpc } from '@/lib/api';
import { Button, Card, Chip, Disclaimer, Display, Empty, ErrorText, H2, Label, LoadError, Loading, P, Pill, ProgressBar, Row, Screen, Strong } from '@/components/ui';
import { Receipt } from '@/components/Receipt';
import { MatesLocks } from '@/components/MatesLocks';
import { WatchAlong } from '@/components/WatchAlong';
import { countdown, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type MatchRow, type OptionRow, type PickRow, type QuestionRow, type ScoreRow } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { MATCH_TYPES, isFieldMatch } from '@game/matchTypes.ts';
import { LATE_MARGIN_MINUTES } from '@game/late.ts';
import { brandColor, c, font, radius, space, scheme } from '@/theme/tokens';
import { UpdatedAgo } from '@/components/UpdatedAgo';

const STIP_LABEL: Record<string, string> = Object.fromEntries(MATCH_TYPES.filter((t) => t.key !== 'standard').map((t) => [t.key, t.label]));

export default function ShowScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const show = useShow(id);
  const questions = useQuestions(id);
  const matches = useMatches(id);
  const mine = useMyPicks(id);
  const reveals = useReveals();
  const reveal = useReveal();
  const groups = useMyGroups();
  const { profile, userId } = useAuth();
  const [now, setNow] = useState(Date.now());
  const [league, setLeague] = useState<string>('global');
  const [showHelp, setShowHelp] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (groups.data?.length && league === 'global') setLeague(groups.data[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups.data?.length]);

  const s = show.data;
  const locked = !!s && Date.parse(s.locks_at) <= now;
  const settled = s?.status === 'settled';
  const shielded = settled && profile?.spoiler_free !== false && !reveals.data?.has(s!.id);
  const allPicks = useAllPicks(id, locked);
  const split = useQuery({
    queryKey: ['split', id, league],
    enabled: !!id && locked,
    queryFn: () => rpc<{ question_id: string; option_id: string; picks: number }[]>('pick_split', { p_show: id, p_group: league === 'global' ? null : league }),
  });
  const scores = useLeagueScores(settled ? league : undefined);
  // live results while the show is on (spoilers: hidden until you ask, if Spoiler Shield is on)
  const liveWindow = !!s && locked && !settled && s.status === 'published';
  const [liveOn, setLiveOn] = useState(false);
  const showLive = liveWindow && (liveOn || profile?.spoiler_free === false);
  const live = useQuery({
    queryKey: ['live', id],
    enabled: showLive,
    refetchInterval: 60_000,
    queryFn: async () => new Map((await rpc<{ question_id: string; option_ids: string[]; sources: number; confirmed: boolean }[]>('live_results', { p_show: id })).map((r) => [r.question_id, r])),
  });
  // matches still to come once the show's on: open for a late pick (see game/late.ts)
  const lateQ = useQuery({
    queryKey: ['late', id],
    enabled: liveWindow,
    refetchInterval: 60_000,
    queryFn: async () => new Set(await rpc<string[]>('late_open', { p_show: id })),
  });
  // show props worked out from confirmed match answers (title-change count, any DQ) — same rules as scoring
  const liveAll = useMemo(() => {
    const m = new Map(live.data ?? []);
    const qs = questions.data ?? [];
    const known = new Map<string, KnownAnswer>();
    for (const q of qs) {
      if (q.derived) continue;
      const r = m.get(q.id);
      const opts = q.options.filter((o) => r?.option_ids.includes(o.id));
      known.set(q.key, r?.confirmed ? { state: 'settled', correctKeys: opts.map((o) => o.key), correctLabels: opts.map((o) => o.label) } : { state: 'waiting', correctKeys: [], correctLabels: [] });
    }
    for (const q of qs) {
      if (!q.derived || q.derived === 'mirror') continue;
      const d = deriveAnswer({ key: q.key, derived: q.derived as 'title_changes_count' | 'any_dq', options: q.options.map((o) => ({ key: o.key, label: o.label })) }, known);
      if (d.state === 'settled') m.set(q.id, { question_id: q.id, option_ids: q.options.filter((o) => d.correctKeys.includes(o.key)).map((o) => o.id), sources: 2, confirmed: true });
    }
    return m;
  }, [live.data, questions.data]);
  // your run of Locks that landed — shown while you pick, so you know what's on the line
  const history = useLeagueScores(!locked ? 'global' : undefined);
  const allShows = useShows();
  const lockRun = useMemo(() => lockStreaks(userId ?? '', history.data ?? [], new Map((allShows.data ?? []).map((x) => [x.id, x.starts_at]))).current, [history.data, allShows.data, userId]);
  const groupInfo = useGroup(league !== 'global' ? league : undefined);

  // questions grouped under their match, in card order; show-wide questions last
  const sections = useMemo(() => {
    const qs = questions.data ?? [];
    const out: { key: string; match?: MatchRow; questions: QuestionRow[] }[] = [];
    for (const q of qs) {
      const key = q.match_key ?? '__show__';
      let sec = out.find((x) => x.key === key);
      if (!sec) {
        sec = { key, match: matches.data?.find((m) => m.key === q.match_key), questions: [] };
        out.push(sec);
      }
      sec.questions.push(q);
    }
    // card order = the match order (announced order before the show, running order once it's on)
    const ordered = out.filter((x) => x.key !== '__show__').sort((a, b) => (a.match?.sort ?? 999) - (b.match?.sort ?? 999));
    return [...ordered, ...out.filter((x) => x.key === '__show__')];
  }, [questions.data, matches.data]);

  if (show.isLoading || questions.isLoading) return <Loading />;
  if (show.isError || questions.isError) return <LoadError error={show.error ?? questions.error} onRetry={() => { show.refetch(); questions.refetch(); }} />;
  if (!s) return <Screen><Empty title="Card not found" icon="help-circle-outline" /></Screen>;

  const myPicks = new Map((mine.data ?? []).map((p) => [p.question_id, p]));
  const qs = questions.data ?? [];
  const openQs = qs.filter((q) => q.status !== 'void');
  const picked = openQs.filter((q) => myPicks.has(q.id)).length;
  const myLock = [...myPicks.values()].find((p) => p.is_lock);
  // open for a late pick: the server says so and you haven't picked it (one go, no changes)
  const lateIds = new Set([...(lateQ.data ?? [])].filter((x) => !myPicks.has(x)));
  // questions added after you started picking get a NEW tag
  const firstPickAt = [...myPicks.values()].reduce<string | null>((min, p) => (!min || p.picked_at < min ? p.picked_at : min), null);
  const kickoffClose = !locked && !!s.locked_early_at && Date.parse(s.locked_early_at) < Date.parse(s.starts_at) && (matches.data ?? []).some((m) => m.is_kickoff);
  const taped = !!s.taping_starts_at && s.taping_starts_at < s.starts_at;
  const showScores = (scores.data ?? []).filter((r) => r.show_id === s.id);
  const myScore = showScores.find((r) => r.user_id === userId);
  const names = new Map((groupInfo.data?.members ?? []).map((m) => [m.user_id, m.profiles?.display_name ?? 'Someone']));
  const color = brandColor(s.kind);
  const theme = eventTheme(s);
  const booker = isBooker(s);
  const event = s.title.replace(/^Booker:\s*/, '');
  const kindLabel = booker ? 'Booker mode' : SHOW_KIND_LABEL[s.kind];

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />

      <View style={{ gap: space(3) }}>
        {theme ? (
          // a premium live event gets its own banner, in its own colours
          <View style={{ borderRadius: radius.lg, overflow: 'hidden', borderWidth: theme.prestige === 'mega' ? 2 : 1, borderColor: theme.prestige === 'mega' ? theme.accent : `${theme.accent}66`, paddingHorizontal: space(4), paddingVertical: theme.prestige === 'mega' ? space(8) : space(6), gap: space(1.5) }}>
            <EventBackdrop theme={theme} />
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11.5, letterSpacing: 2, color: theme.accent }}>{kindLabel.toUpperCase()} · {when(s.starts_at).toUpperCase()}</Text>
            <Display style={theme.prestige === 'mega' ? { fontSize: 46, lineHeight: 48, color: scheme === 'light' ? c.text : '#FFF6D8', textShadowColor: scheme === 'light' ? 'transparent' : theme.accent, textShadowRadius: 18 } : { color: c.text }}>{s.title}</Display>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, letterSpacing: 1.6, color: theme.accent, textTransform: 'uppercase' }}>{theme.tag}</Text>
          </View>
        ) : (
          <>
            <Label color={booker ? c.gold : color}>{kindLabel} · {when(s.starts_at)}</Label>
            <Display>{s.title}</Display>
          </>
        )}
        <Row style={{ flexWrap: 'wrap' }}>
          {!locked ? <Pill label={`${taped || booker ? 'Closes' : 'Bell'} in ${countdown(s.locks_at, now)}`} icon="notifications-outline" color={c.primary} /> : null}
          {booker && !locked ? <Pill label={`Early bonus ×${earlyBonusNow(s, now).toFixed(2).replace(/0$/, '')}`} icon="trending-up-outline" color={c.gold} /> : null}
          {taped && !locked ? <Pill label="Pre-taped" icon="videocam-outline" color={c.gold} /> : null}
          {kickoffClose ? <Pill label="Closes at the Kickoff" icon="alarm-outline" color={c.gold} /> : null}
          {locked && !settled && lateIds.size ? <Pill label={`${lateIds.size} still open`} icon="time-outline" color={c.primary} /> : null}
          {locked && !settled && !lateIds.size ? <Pill label="Picks locked" icon="lock-closed" color={c.muted} /> : null}
          {settled ? <Pill label="Results confirmed" icon="checkmark-circle" color={c.good} /> : null}
          {!locked && openQs.length ? <Pill label={`${myLock ? 'Lock placed' : 'Lock unused'}${lockRun >= 2 ? ` · ${lockRun} in a row` : ''}`} icon={myLock ? 'lock-closed' : 'lock-open-outline'} color={myLock ? c.gold : c.faint} /> : null}
        </Row>
        {!locked && openQs.length ? (
          <View style={{ gap: space(1.5) }}>
            <ProgressBar value={openQs.length ? picked / openQs.length : 0} />
            <Row style={{ justifyContent: 'space-between' }}>
              <P muted style={{ fontSize: 13 }}>{picked} of {openQs.length} picked</P>
              <Pressable onPress={() => setShowHelp((v) => !v)} accessibilityRole="button">
                <Row gap={1}>
                  <Ionicons name="help-circle-outline" size={15} color={c.muted} />
                  <P muted style={{ fontSize: 13 }}>How points work</P>
                </Row>
              </Pressable>
            </Row>
          </View>
        ) : null}
        {booker && !locked ? <P muted style={{ fontSize: 13 }}>Long-range calls for {event}, worth about 3 times a normal pick. The earlier you call it, the bigger the bonus: it shrinks to ×1 by the bell. Changing a pick restarts its bonus from now.</P> : null}
        {booker && locked && !settled ? <P muted style={{ fontSize: 13 }}>Calls locked. They’re scored automatically once the {event} results are in.</P> : null}
        {cardStillFilling(s, matches.data ?? [], now) ? <P muted style={{ fontSize: 13 }}>Card still being announced. More matches may be added before the bell.</P> : null}
        {taped && !locked ? <P muted style={{ fontSize: 13 }}>This show is taped ahead of time, so picks close when taping starts ({when(s.locks_at)}), not when it airs.</P> : null}
        {kickoffClose ? <P muted style={{ fontSize: 13 }}>There’s a Kickoff match before the main show, so the whole card closes when the Kickoff starts ({when(s.locks_at)}).</P> : null}
        {locked && !settled && !booker ? <P muted style={{ fontSize: 13 }}>Results come from the results sites as each match ends. Points go out as soon as every match is confirmed.</P> : null}
        {locked && !settled && lateIds.size ? <P muted style={{ fontSize: 13 }}>Matches still to come can be picked now, one tap and no changes. A late pick counts only if it’s made at least {LATE_MARGIN_MINUTES} minutes before that match finishes.</P> : null}
      </View>

      {showHelp ? <HowItWorks booker={booker} /> : null}

      {locked && (groups.data?.length ?? 0) > 0 ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {groups.data!.map((g) => <Chip key={g.id} label={g.name} icon="people" active={league === g.id} onPress={() => setLeague(g.id)} />)}
          <Chip label="Everyone" icon="globe-outline" active={league === 'global'} onPress={() => setLeague('global')} />
        </Row>
      ) : null}

      {shielded ? (
        <Card style={{ alignItems: 'center', paddingVertical: space(8), gap: space(3) }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="eye-off" size={26} color={c.primary} />
          </View>
          <H2 style={{ textAlign: 'center' }}>Results are in</H2>
          <P muted style={{ textAlign: 'center', maxWidth: 320 }}>Spoiler Shield is on. Nothing is shown until you tap. Watch the show first if you haven’t.</P>
          <Button title="Reveal results" icon="eye-outline" onPress={() => reveal.mutate(s.id)} loading={reveal.isPending} />
        </Card>
      ) : null}

      {settled && !shielded && myScore ? <MyResult score={myScore} rank={showScores.findIndex((r) => r.user_id === userId) + 1} of={showScores.length} questions={qs} showTitle={s.title} /> : null}

      {qs.length === 0 ? <Empty icon="hourglass-outline" title="Card coming soon" body="The card fills in automatically as WWE announces matches. It’s usually 1 to 3 days before the show. Check back, or watch for the “New card” notification." /> : null}

      {liveWindow && !booker ? (
        <Card style={{ gap: space(2), borderColor: `${c.primary}66` }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={2}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary }} />
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, letterSpacing: 1, color: c.text }}>LIVE RESULTS</Text>
            </Row>
            {showLive ? <UpdatedAgo at={live.dataUpdatedAt} /> : null}
          </Row>
          {showLive ? (
            <P muted style={{ fontSize: 13 }}>
              {liveAll.size ? 'Match results show on the card as the results pages report them: “Early” is one site so far, “Confirmed” is two sites agreeing, WWE.com, or one site unchallenged for 30 minutes. Points go out once every match is confirmed.' : 'Nothing reported yet. Results appear here as each match finishes.'}
            </P>
          ) : (
            <>
              <P muted style={{ fontSize: 13 }}>See who’s won so far, match by match. Spoilers, so only if you’re watching live.</P>
              <Button small variant="secondary" icon="eye-outline" title="Show live results" onPress={() => setLiveOn(true)} />
            </>
          )}
        </Card>
      ) : null}

      {showLive && !booker && league !== 'global' ? (
        <WatchAlong groupName={groups.data?.find((g) => g.id === league)?.name ?? 'Your group'} questions={sections.flatMap((sec) => sec.questions)} picks={allPicks.data ?? []} names={names} live={liveAll} />
      ) : null}

      {sections.map((sec) => {
        const blockProps = (q: QuestionRow, i: number) => ({
          first: i === 0,
          showId: s.id,
          q,
          match: sec.match,
          pick: myPicks.get(q.id),
          isNew: !locked && !!firstPickAt && !!q.created_at && q.created_at > firstPickAt && !myPicks.has(q.id),
          myLockQuestion: myLock?.question_id,
          locked: locked && !lateIds.has(q.id),
          late: lateIds.has(q.id),
          revealResults: settled && !shielded,
          split: split.data?.filter((x) => x.question_id === q.id),
          groupPicks: league !== 'global' ? (allPicks.data ?? []).filter((p) => p.question_id === q.id && names.has(p.user_id)) : [],
          names,
          breakdown: myScore?.breakdown.find((b) => b.questionId === q.id),
          liveResult: showLive ? liveAll.get(q.id) : undefined,
        });
        return (
          <View key={sec.key} style={{ gap: space(2.5) }}>
            {sec.match ? <MatchHeader match={sec.match} picked={pickedSide(sec.match, sec.questions, myPicks)} /> : <ShowPropsHeader booker={booker} />}
            {!locked && sec.questions.length > 1 ? (
              <MatchStepper questions={sec.questions} picks={myPicks} renderBlock={(q, onPicked) => <QuestionBlock key={q.id} {...blockProps(q, 0)} onPicked={onPicked} />} />
            ) : (
              <Card style={{ gap: 0, padding: 0 }}>
                {sec.questions.map((q, i) => <QuestionBlock key={q.id} {...blockProps(q, i)} />)}
              </Card>
            )}
          </View>
        );
      })}
      {locked ? <MatesLocks showId={s.id} picks={allPicks.data ?? []} questions={questions.data ?? []} /> : null}
      {!locked && openQs.length ? <ConfirmBar showId={s.id} showTitle={s.title} left={openQs.length - picked} /> : null}
      <Disclaimer />
    </Screen>
  );
}

/** The end of the card: confirm your picks → a short "Picks confirmed" moment → back home. */
function ConfirmBar({ showId, showTitle, left }: { showId: string; showTitle: string; left: number }) {
  const confirmed = useMyConfirmation(showId);
  const confirm = useConfirmPicks(showId);
  const [party, setParty] = useState(false);
  if (left > 0) {
    return (
      <Card style={{ alignItems: 'center', gap: space(1), paddingVertical: space(4) }}>
        <Strong>{left} {left === 1 ? 'pick' : 'picks'} to go</Strong>
        <P muted style={{ fontSize: 13 }}>Make every pick, then confirm your card.</P>
      </Card>
    );
  }
  return (
    <>
      {confirmed.data ? (
        <Card tone="good" style={{ gap: space(2), alignItems: 'center', paddingVertical: space(4) }}>
          <Row gap={2}><Ionicons name="checkmark-done-circle" size={20} color={c.good} /><Strong>Picks confirmed</Strong></Row>
          <P muted style={{ fontSize: 13, textAlign: 'center' }}>You can still change anything until the bell. It stays confirmed.</P>
        </Card>
      ) : (
        <View style={{ gap: space(2) }}>
          <Button title="Confirm picks" icon="checkmark-done" onPress={() => confirm.mutate(undefined, { onSuccess: () => { bell(3); setParty(true); } })} loading={confirm.isPending} />
          <ErrorText error={confirm.error} />
        </View>
      )}
      <Celebration
        visible={party}
        title="Picks confirmed"
        body={`You're booked for ${showTitle}. We'll tell you when the results are in.`}
        primary={{ label: 'Back to home', onPress: () => { setParty(false); router.replace('/'); } }}
        secondary={{ label: 'Keep looking at my card', onPress: () => setParty(false) }}
      />
    </>
  );
}

function HowItWorks({ booker }: { booker?: boolean }) {
  const rows: [string, string, string][] = [
    ...(booker ? [['time-outline', 'Early call', 'Booker picks earn up to ×1.5 for calling it early: the full bonus the day the card opens, shrinking to ×1 at the bell. Changing a pick restarts its bonus from that moment.'] as [string, string, string]] : []),
    ['hand-left-outline', 'Pick', 'Tap an answer. Nobody sees your picks until the bell.'],
    ['trending-up-outline', 'Bold Call', 'The fewer people who made your pick, the more it’s worth when it lands: ×1 if everyone had it, ×2.5 at 1 in 4, up to ×3 for a blinder. Long shots that land make up for the ones that miss.'],
    ['lock-closed-outline', 'Lock', 'One per card: ×2 if right, up to ×3 if hardly anyone else made that pick. Nothing lost if wrong, except on “safe bets” like “no cash-in tonight”, which cost points if they miss. No single pick can be worth more than ×5.'],
  ];
  return (
    <Card style={{ gap: space(3.5) }}>
      {rows.map(([icon, title, body]) => (
        <Row key={title} gap={3} style={{ alignItems: 'flex-start' }}>
          <Ionicons name={icon as never} size={18} color={title === 'Lock' ? c.gold : c.primary} style={{ marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Strong>{title}</Strong>
            <P muted style={{ fontSize: 14 }}>{body}</P>
          </View>
        </Row>
      ))}
    </Card>
  );
}

/** Short tab names for the questions inside one match. */
const STEP_LABEL: Record<string, string> = {
  winner: 'Winner', finish: 'Finish', fall: 'The fall', title_change: 'Title', first_eliminated: 'First out', most_eliminations: 'Most elims',
  iron_man: 'Iron man', sole_survivor: 'Sole survivor', entrant_1: '#1', entrant_30: '#30', winner_entry_band: "Winner's #", surprise_count: 'Surprises',
  title_changes_count: 'Title changes', any_dq: 'Any DQ', mitb_cash_in: 'Cash-in', mitb_cash_in_success: 'Cash-in wins', futures_winner: 'Pick', futures_yes_no: 'Yes or no',
};

const BOOKER_TITLE: Record<string, string> = { 'undisputed-wwe': 'WWE title', 'world-heavyweight': 'World title', 'women-s-world': 'Women’s World', 'wwe-women-s': 'WWE Women’s', intercontinental: 'IC title', 'united-states': 'US title' };
/** Tab name for a question: Booker calls are named by what they're about, the rest by kind. */
function stepLabel(q: QuestionRow): string | undefined {
  const [prefix, type, ref] = q.key.split(':');
  if (prefix === 'booker') {
    if (type === 'rumble') return ref.startsWith('women') ? 'Women’s Rumble' : 'Men’s Rumble';
    if (type === 'holder') return BOOKER_TITLE[ref] ?? 'Title';
    if (type === 'cashin') return 'Cash-in';
  }
  return STEP_LABEL[q.kind];
}

/**
 * One match = one compact card. Its questions sit behind small tabs; pick an answer and it slides
 * on to the next question you haven't answered. When every question is picked the card folds into
 * a one-line-per-pick summary (tap to change). No endless scrolling on big cards.
 */
function MatchStepper({ questions, picks, renderBlock }: { questions: QuestionRow[]; picks: Map<string, PickRow>; renderBlock: (q: QuestionRow, onPicked: () => void) => React.ReactNode }) {
  const live = questions.filter((q) => q.status !== 'void');
  const firstOpen = Math.max(0, live.findIndex((q) => !picks.has(q.id)));
  const [step, setStep] = useState(firstOpen);
  const allPicked = live.length > 0 && live.every((q) => picks.has(q.id));
  const [editing, setEditing] = useState(!allPicked);
  const [tallest, setTallest] = useState(0);
  const x = React.useRef(new Animated.Value(0)).current;
  const fade = React.useRef(new Animated.Value(1)).current;
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const tabs = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const tabX = React.useRef<number[]>([]);
  useEffect(() => { tabs.current?.scrollTo({ x: Math.max(0, (tabX.current[step] ?? 0) - 24), animated: true }); }, [step]);
  const native = Platform.OS !== 'web';
  // picks arrive after the first render: start on the first unanswered question (until you tap around)
  const touched = React.useRef(false);
  useEffect(() => {
    if (touched.current) return;
    setStep(firstOpen);
    setEditing(!allPicked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks.size]);

  const go = (to: number) => {
    touched.current = true;
    if (to === step || to < 0 || to >= live.length) return;
    const dir = to > step ? 1 : -1;
    x.setValue(dir * 36);
    fade.setValue(0);
    setStep(to);
    Animated.parallel([
      Animated.timing(x, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
      Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: native }),
    ]).start();
  };
  const onPicked = (index: number) => () => {
    touched.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // next unanswered after this one, then any unanswered, else fold up
      const after = live.findIndex((q, i) => i > index && !picks.has(q.id) && q.id !== live[index].id);
      const any = live.findIndex((q, i) => i !== index && !picks.has(q.id));
      const next = after >= 0 ? after : any;
      if (next >= 0) go(next);
      // last one picked: stay put (folding the card would yank the page) — "Done" folds it
    }, 420);
  };

  if (!editing && allPicked) {
    return (
      <Card onPress={() => { touched.current = true; setEditing(true); setStep(0); }} style={{ gap: space(2), padding: space(4) }}>
        {live.map((q) => {
          const p = picks.get(q.id)!;
          const label = q.options.find((o) => o.id === p.option_id)?.label ?? '';
          return (
            <Row key={q.id} gap={2}>
              <Ionicons name="checkmark-circle" size={16} color={c.good} />
              <P muted style={{ fontSize: 13, width: 92 }} numberOfLines={1}>{stepLabel(q) ?? 'Pick'}</P>
              <Strong style={{ flex: 1, fontSize: 14 }} numberOfLines={1}>{label}</Strong>
              {p.is_lock ? <Ionicons name="lock-closed" size={14} color={c.gold} /> : null}
            </Row>
          );
        })}
        <P faint style={{ fontSize: 12, textAlign: 'right' }}>Tap to change</P>
      </Card>
    );
  }

  const q = live[Math.min(step, live.length - 1)];
  return (
    <Card style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
      <ScrollView ref={tabs} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: space(4), paddingTop: space(3.5) }}>
        {live.map((qq, i) => {
          const done = picks.has(qq.id);
          const on = i === step;
          return (
            <Pressable
              key={qq.id}
              onLayout={(e) => { tabX.current[i] = e.nativeEvent.layout.x; }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => go(i)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : 'transparent' }}
            >
              {done ? <Ionicons name="checkmark" size={12} color={on ? c.text : c.good} /> : <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: c.faint }}>{i + 1}</Text>}
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: on ? c.text : done ? c.muted : c.faint }}>{stepLabel(qq) ?? `Q${i + 1}`}</Text>
              {picks.get(qq.id)?.is_lock ? <Ionicons name="lock-closed" size={11} color={c.gold} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      {/* the card never shrinks while you're in it, so nothing below jumps up under your finger */}
      <View style={{ minHeight: tallest }}>
        <Animated.View onLayout={(e) => { const h = e.nativeEvent.layout.height; if (h > tallest) setTallest(h); }} style={{ opacity: fade, transform: [{ translateX: x }] }}>
          {renderBlock(q, onPicked(step))}
        </Animated.View>
      </View>
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: space(4), paddingBottom: space(3) }}>
        <Pressable onPress={() => go(step - 1)} disabled={step === 0} hitSlop={8} style={{ opacity: step === 0 ? 0.3 : 1 }}>
          <Row gap={1}><Ionicons name="chevron-back" size={14} color={c.muted} /><P muted style={{ fontSize: 12.5 }}>Back</P></Row>
        </Pressable>
        <P faint style={{ fontSize: 12 }}>{step + 1} of {live.length}</P>
        {allPicked ? (
          <Pressable onPress={() => { touched.current = true; setEditing(false); }} hitSlop={8}><Row gap={1}><P style={{ fontSize: 12.5, color: c.good }}>Done</P><Ionicons name="checkmark" size={14} color={c.good} /></Row></Pressable>
        ) : (
          <Pressable onPress={() => go(step + 1)} disabled={step >= live.length - 1} hitSlop={8} style={{ opacity: step >= live.length - 1 ? 0.3 : 1 }}>
            <Row gap={1}><P muted style={{ fontSize: 12.5 }}>Skip</P><Ionicons name="chevron-forward" size={14} color={c.muted} /></Row>
          </Pressable>
        )}
      </Row>
    </Card>
  );
}

/** Fight-card header: a tale-of-the-tape banner (red corner vs blue corner) with the title plate. */
/** Which side of a one-on-one you picked to win (for the banner), if any. */
function pickedSide(match: MatchRow, questions: QuestionRow[], picks: Map<string, PickRow>): 0 | 1 | null {
  const w = questions.find((q) => q.kind === 'winner');
  const label = w && w.options.find((o) => o.id === picks.get(w.id)?.option_id)?.label;
  const i = label ? match.sides.findIndex((sd) => sd.label === label) : -1;
  return i === 0 || i === 1 ? i : null;
}

function MatchHeader({ match, picked }: { match: MatchRow; picked: 0 | 1 | null }) {
  const field = isFieldMatch(match.stipulation) || match.sides.length > 2;
  const tags = (
    <Row style={{ flexWrap: 'wrap' }} gap={1.5}>
      {match.is_title_match ? <GoldPlate label={match.title_name ?? 'Title match'} /> : null}
      {STIP_LABEL[match.stipulation] ? <Pill label={STIP_LABEL[match.stipulation]} color={c.muted} /> : null}
      {match.is_kickoff ? <Pill label="Kickoff" color={c.muted} /> : null}
    </Row>
  );
  if (field) {
    return (
      <View style={{ gap: space(2) }}>
        {tags}
        <View style={{ borderRadius: 6, overflow: 'hidden', borderWidth: 1, borderColor: c.border, padding: space(3.5), backgroundColor: c.panel }}>
          <PosterBackdrop color={match.stipulation === 'rumble' ? c.gold : c.primary} />
          <Text style={headerStyle}>{match.name ?? STIP_LABEL[match.stipulation] ?? 'Match'}</Text>
          <P muted style={{ fontSize: 12.5 }}>{match.sides.length} {match.stipulation === 'rumble' ? 'announced so far' : 'in the match'}{match.sides.length <= 8 ? ` · ${match.sides.map((sd) => sd.label).join(', ')}` : ''}</P>
        </View>
      </View>
    );
  }
  return (
    <View style={{ gap: space(2) }}>
      {tags}
      <TaleOfTape left={match.sides[0]?.label ?? ''} right={match.sides[1]?.label ?? ''} picked={picked} />
    </View>
  );
}
const headerStyle = { fontFamily: font.displayHeavy, fontSize: 24, lineHeight: 27, color: c.text, textTransform: 'uppercase' as const, transform: [{ skewX: '-6deg' }] };

function ShowPropsHeader({ booker }: { booker?: boolean }) {
  return (
    <View style={{ gap: space(1.5), paddingHorizontal: space(1) }}>
      <Pill label={booker ? 'Booker mode' : 'Show props'} icon={booker ? 'briefcase' : 'sparkles-outline'} color={booker ? c.gold : c.futures} />
      <Text style={headerStyle}>{booker ? 'Your calls' : 'Around the show'}</Text>
    </View>
  );
}

/** "Alpha vs Bravo: who wins?" → "Who wins?" under its match header. */
function shortPrompt(q: QuestionRow, match?: MatchRow): string {
  if (!match) return q.prompt;
  const prefixes = [match.name, match.sides.map((sd) => sd.label).join(' vs ')].filter(Boolean).map((p) => `${p}: `);
  const hit = prefixes.find((p) => q.prompt.startsWith(p));
  const t = hit ? q.prompt.slice(hit.length) : q.prompt;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function QuestionBlock({ showId, q, match, first, pick, isNew, myLockQuestion, locked, late, revealResults, split, groupPicks, names, breakdown, onPicked, liveResult }: {
  onPicked?: () => void;
  /** picking after the bell (one go, counts if 25+ minutes before the match ends) */
  late?: boolean;
  liveResult?: { option_ids: string[]; sources: number; confirmed: boolean };
  showId: string;
  q: QuestionRow;
  match?: MatchRow;
  first: boolean;
  pick?: PickRow;
  isNew?: boolean;
  myLockQuestion?: string;
  locked: boolean;
  revealResults: boolean;
  split?: { option_id: string; picks: number }[];
  groupPicks: PickRow[];
  names: Map<string, string>;
  breakdown?: ScoreRow['breakdown'][number];
}) {
  const submit = useSubmitPick(showId);
  const clear = useClearPick(showId);
  const callSurprise = useCallSurprise(showId);
  const total = (split ?? []).reduce((a, b) => a + Number(b.picks), 0);
  const isLock = !!pick?.is_lock;
  const voided = (revealResults || locked) && q.status === 'void';
  const pickedOption = q.options.find((o) => o.id === pick?.option_id);
  const penalty = pickedOption?.lock_penalty ?? 0;
  const ifWrong = penalty > 0 ? `−${penalty} if wrong (a safe bet costs if it misses)` : 'nothing lost if wrong';

  function choose(o: OptionRow) {
    if (locked) return;
    tick();
    if (pick?.option_id === o.id) clear.mutate(q.id);
    else {
      submit.mutate({ questionId: q.id, optionId: o.id, isLock });
      onPicked?.();
    }
  }

  const optionState = (o: OptionRow) => {
    const count = Number(split?.find((x) => x.option_id === o.id)?.picks ?? 0);
    return {
      dim: voided || (!locked && !!pick && pick.option_id !== o.id),
      strike: voided,
      live: liveResult && liveResult.option_ids.includes(o.id) ? (liveResult.confirmed ? 'confirmed' as const : 'early' as const) : null,
      chosen: pick?.option_id === o.id,
      right: revealResults && !voided && q.correct_option_ids.includes(o.id),
      pct: total ? Math.round((count / total) * 100) : 0,
      who: groupPicks.filter((p) => p.option_id === o.id).map((p) => (names.get(p.user_id) ? `${names.get(p.user_id)}${p.called_name ? ` (said ${p.called_name})` : ''}` : null)).filter(Boolean) as string[],
    };
  };

  // two-way winner question → versus tiles; "No winner" stays as a small row
  const sideOptions = q.kind === 'winner' && match && match.sides.length === 2 ? q.options.filter((o) => match.sides.some((sd) => sd.label === o.label)) : [];
  const versus = sideOptions.length === 2;
  const rest = versus ? q.options.filter((o) => !sideOptions.includes(o)) : q.options;
  // long lists of names (Rumble entrants) sit in a two-column grid
  // (long-range calls with a short list stay as a plain list)
  const named = rest.filter((o) => !o.is_catch_all).length;
  const grid = !versus && (q.kind === 'futures_winner' ? named >= 11 : named >= 5 && rest.every((o) => o.is_catch_all || o.label.length <= 20));
  // once locked, a whole-roster list only shows the names someone actually picked (and the answer)
  const shown = locked && named > 16 ? rest.filter((o) => { const st = optionState(o); return o.is_catch_all || st.pct > 0 || st.chosen || st.right || !!st.live; }) : rest;

  return (
    <View style={{ padding: space(4), gap: space(3), borderTopWidth: first ? 0 : 1, borderTopColor: c.border, backgroundColor: voided ? '#08090C' : undefined }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }} gap={3}>
        <View style={{ flex: 1 }}>
          <Strong style={{ fontSize: 15.5 }}>{shortPrompt(q, match)}</Strong>
          {grid && !locked ? <P faint style={{ fontSize: 12.5 }}>{pointsLine(q.options)} · {q.options.find((o) => o.is_catch_all)?.label === 'Someone else' ? 'anyone else' : 'surprise'} +{q.options.find((o) => o.is_catch_all)?.points ?? 0}</P> : null}
        </View>
        {isNew ? <Pill label="New" icon="sparkles" color={c.fill} solid /> : null}
        {isLock ? <Pill label="Lock" icon="lock-closed" color={c.gold} solid /> : null}
        {revealResults && breakdown ? <Points value={breakdown.points} /> : null}
      </Row>
      {voided ? (
        <Row gap={3} style={{ backgroundColor: c.surfaceAlt, borderRadius: 6, borderWidth: 1, borderColor: c.borderStrong, padding: space(3) }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#000', borderWidth: 2, borderColor: c.faint, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={20} color={c.muted} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 18, letterSpacing: 2, color: c.muted }}>VOID</Text>
            <P faint style={{ fontSize: 12.5 }}>{q.void_reason ?? 'It didn’t happen'}, no points either way{isLock ? ', and your Lock is refunded' : ''}.</P>
          </View>
        </Row>
      ) : null}

      {versus ? (
        <Row gap={2} style={{ alignItems: 'stretch' }}>
          {sideOptions.map((o, i) => (
            <React.Fragment key={o.id}>
              {i === 1 ? <View style={{ justifyContent: 'center' }}><Text style={{ fontFamily: font.displayHeavy, color: c.faint, fontSize: 14 }}>VS</Text></View> : null}
              <VersusTile o={o} {...optionState(o)} locked={locked} showSplit={locked && total > 0} onPress={() => choose(o)} />
            </React.Fragment>
          ))}
        </Row>
      ) : null}

      {rest.length && grid && !locked ? (
        <NamePicker
          options={rest}
          pick={pick}
          busy={submit.isPending || callSurprise.isPending}
          onChoose={(o) => { tick(); submit.mutate({ questionId: q.id, optionId: o.id, isLock }); onPicked?.(); }}
          onSurprise={async (name) => {
            const surprise = rest.find((o) => o.is_catch_all);
            if (!surprise) return;
            tick();
            await submit.mutateAsync({ questionId: q.id, optionId: surprise.id, isLock });
            if (name) await callSurprise.mutateAsync({ questionId: q.id, name });
            onPicked?.();
          }}
          onClear={() => clear.mutate(q.id)}
        />
      ) : rest.length && grid ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {shown.map((o) => (
            <View key={o.id} style={{ flexBasis: o.is_catch_all ? '100%' : '48%', flexGrow: 1 }}>
              <OptionRowView o={o} {...optionState(o)} locked={locked} showSplit={locked && total > 0} compact hidePoints onPress={() => choose(o)} />
            </View>
          ))}
        </View>
      ) : rest.length ? (
        <View style={{ gap: space(2) }}>
          {rest.map((o) => <OptionRowView key={o.id} o={o} {...optionState(o)} locked={locked} showSplit={locked && total > 0} compact={versus} muted={versus} onPress={() => choose(o)} />)}
        </View>
      ) : null}

      {!locked && pick ? (
        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }} gap={2}>
          <Row gap={1.5}>
            <Ionicons name={submit.isPending || clear.isPending ? 'ellipsis-horizontal-circle' : 'checkmark-circle'} size={16} color={submit.isPending || clear.isPending ? c.muted : c.good} />
            <P style={{ fontSize: 13, color: submit.isPending || clear.isPending ? c.muted : c.good }}>{submit.isPending || clear.isPending ? 'Saving…' : isLock ? `Pick saved · your Lock (×2–3, ${ifWrong})` : 'Pick saved'}</P>
          </Row>
          {q.lockable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isLock ? 'Remove your Lock from this pick' : 'Make this pick your Lock'}
              hitSlop={8}
              onPress={() => { if (isLock) tick(); else lock(); submit.mutate({ questionId: q.id, optionId: pick.option_id, isLock: !isLock }); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1, borderColor: isLock ? c.gold : c.borderStrong, backgroundColor: isLock ? c.goldSoft : 'transparent', opacity: pressed ? 0.7 : 1 })}
            >
              <Ionicons name={isLock ? 'lock-closed' : 'lock-open-outline'} size={12} color={isLock ? c.gold : c.muted} />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: isLock ? c.gold : c.muted }}>{isLock ? 'Locked' : myLockQuestion ? 'Move Lock here' : 'Use my Lock'}</Text>
            </Pressable>
          ) : null}
        </Row>
      ) : null}
      {revealResults && breakdown?.correct && breakdown.share <= 0.25 ? (
        <Row gap={1.5}>
          <Ionicons name="flame" size={14} color={c.gold} />
          <P style={{ color: c.gold, fontSize: 13 }}>{breakdown.share <= 0.1 ? 'Blinder' : 'Bold Call'}, only {Math.max(1, Math.round(breakdown.share * 100))}% picked this.</P>
        </Row>
      ) : null}
      {q.admin_confirm_only && !locked ? <P faint style={{ fontSize: 12 }}>Confirmed by hand after the show.</P> : null}
      {late ? (
        <Row gap={1.5}>
          <Ionicons name="time-outline" size={14} color={c.primary} />
          <P style={{ fontSize: 12.5, color: c.muted }}>Still open: one tap, no changes. Counts if picked {LATE_MARGIN_MINUTES}+ min before it ends.</P>
        </Row>
      ) : null}
      <ErrorText error={submit.error ?? clear.error ?? callSurprise.error} />
    </View>
  );
}

/**
 * Big field matches (Rumble, Chamber, Money in the Bank): type a name instead of scanning a wall of
 * buttons. Announced names come up as you type; anyone else is a surprise entrant — your guess is
 * saved with it and shown to your group after the bell (the points come from "surprise" itself).
 */
/** "+30 each", or "+20 to +35" when the names are worth different amounts (champion vs challengers). */
function pointsLine(options: OptionRow[]) {
  const pts = options.filter((o) => !o.is_catch_all).map((o) => o.points);
  const lo = Math.min(...pts), hi = Math.max(...pts);
  return lo === hi ? `+${lo} each` : `+${lo} to +${hi}`;
}

function NamePicker({ options, pick, busy, onChoose, onSurprise, onClear }: {
  options: OptionRow[]; pick?: PickRow; busy: boolean;
  onChoose: (o: OptionRow) => void; onSurprise: (name: string | null) => void; onClear: () => void;
}) {
  const named = options.filter((o) => !o.is_catch_all);
  const surprise = options.find((o) => o.is_catch_all);
  const [text, setText] = useState('');
  const [browse, setBrowse] = useState(false);
  const chosen = options.find((o) => o.id === pick?.option_id);
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const t = norm(text);
  const hits = t.length >= 1 ? named.filter((o) => norm(o.label).split(' ').some((w) => w.startsWith(t)) || norm(o.label).startsWith(t)).slice(0, 5) : [];
  const exact = named.find((o) => norm(o.label) === t);
  // Booker lists end in "Someone else" (anyone not listed), Rumble cards in a surprise entrant
  const other = surprise?.label === 'Someone else';

  if (chosen) {
    const isSurprise = chosen.is_catch_all;
    return (
      <Row style={{ justifyContent: 'space-between', backgroundColor: c.fill, borderRadius: 6, paddingHorizontal: space(3.5), paddingVertical: space(3), shadowColor: c.primary, shadowOpacity: 0.4, shadowRadius: 12 }} gap={2}>
        <Row gap={2} style={{ flex: 1 }}>
          <Ionicons name="checkmark-circle" size={20} color="#fff" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.8)' }}>YOUR PICK</Text>
            <Text numberOfLines={1} style={{ fontFamily: font.displayHeavy, fontSize: 20, color: '#fff', textTransform: 'uppercase' }}>{isSurprise ? (pick?.called_name ? `${pick.called_name}` : other ? 'Someone else' : 'A surprise entrant') : chosen.label}</Text>
            <P style={{ fontSize: 12, color: 'rgba(255,255,255,0.8)' }}>{isSurprise ? `${other ? 'Not on the list' : 'Surprise entrant'} · +${chosen.points}` : `+${chosen.points}`}</P>
          </View>
        </Row>
        <Pressable onPress={() => { setText(''); onClear(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Change this pick">
          <P style={{ fontSize: 13, color: '#fff', textDecorationLine: 'underline' }}>Change</P>
        </Pressable>
      </Row>
    );
  }

  return (
    <View style={{ gap: space(2) }}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Type a name…"
        placeholderTextColor={c.faint}
        autoCorrect={false}
        autoCapitalize="words"
        editable={!busy}
        returnKeyType="done"
        onSubmitEditing={() => { if (exact) onChoose(exact); }}
        accessibilityLabel="Type a wrestler's name"
        style={{ fontFamily: font.bodySemi, fontSize: 16, color: c.text, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingHorizontal: space(3.5), paddingVertical: space(3) }}
      />
      {hits.length || (t.length >= 2 && surprise) ? (
        <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
          {hits.map((o, i) => (
            <Pressable key={o.id} onPress={() => onChoose(o)} style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space(3.5), paddingVertical: space(3), backgroundColor: pressed ? c.raised : c.surface, borderTopWidth: i ? 1 : 0, borderTopColor: c.border })}>
              <Strong>{o.label}</Strong><P muted style={{ fontSize: 12.5 }}>+{o.points}</P>
            </Pressable>
          ))}
          {t.length >= 2 && surprise && !exact ? (
            <Pressable onPress={() => onSurprise(text.trim())} style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space(3.5), paddingVertical: space(3), backgroundColor: pressed ? c.raised : c.surface, borderTopWidth: hits.length ? 1 : 0, borderTopColor: c.border })}>
              <View style={{ flex: 1 }}>
                <Strong numberOfLines={1}>“{text.trim()}” {other ? '(not on the list)' : 'as a surprise'}</Strong>
                <P muted style={{ fontSize: 12 }}>{other ? 'Scores as Someone else' : 'Not announced yet. Scores as a surprise entrant'}</P>
              </View>
              <P style={{ fontSize: 12.5, color: c.gold }}>+{surprise.points}</P>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => setBrowse((b) => !b)} hitSlop={6}>
          <P muted style={{ fontSize: 12.5 }}>{browse ? 'Hide' : `See all ${named.length}${other ? '' : ' announced'}`}</P>
        </Pressable>
        {surprise ? (
          <Pressable onPress={() => onSurprise(null)} hitSlop={6}>
            <P style={{ fontSize: 12.5, color: c.gold }}>{other ? 'Just pick “Someone else”' : 'Just pick “surprise”'} (+{surprise.points})</P>
          </Pressable>
        ) : null}
      </Row>
      {browse ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {named.map((o) => (
            <Pressable key={o.id} onPress={() => onChoose(o)} style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.raised : c.surfaceAlt })}>
              <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.text }}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

interface OptState { chosen: boolean; dim: boolean; right: boolean; pct: number; who: string[]; live?: 'confirmed' | 'early' | null; strike?: boolean }

function VersusTile({ o, chosen, dim, right, pct, who, locked, showSplit, onPress, live, strike }: OptState & { o: OptionRow; locked: boolean; showSplit: boolean; onPress: () => void }) {
  const mine = chosen && !locked; // while picking: your pick is solid red, the other side fades
  const border = right || live === 'confirmed' ? c.good : live === 'early' ? c.gold : chosen ? c.primary : c.border;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: chosen, disabled: locked }}
      accessibilityLabel={`${o.label}${chosen ? ', your pick' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [{ flex: 1, minHeight: 96, borderRadius: 6, borderWidth: chosen || right || live ? 2 : 1, borderColor: border, backgroundColor: mine ? c.fill : c.surfaceAlt, padding: space(3), justifyContent: 'space-between', overflow: 'hidden', opacity: dim ? 0.45 : 1 }, mine && { shadowColor: c.primary, shadowOpacity: 0.45, shadowRadius: 14 }, pressed && !locked && { opacity: 0.85 }]}
    >
      {showSplit ? <View style={{ position: 'absolute', left: 0, bottom: 0, right: 0, height: `${pct}%`, backgroundColor: right ? c.goodSoft : chosen ? c.primarySoft : 'rgba(244,238,227,0.06)' }} /> : null}
      <Row style={{ justifyContent: 'space-between' }}>
        {right ? <Ionicons name="checkmark-circle" size={18} color={c.good} /> : chosen ? <Ionicons name="checkmark-circle" size={18} color={mine ? '#fff' : c.primary} /> : <Ionicons name="radio-button-off" size={18} color={c.faint} />}
        {mine ? <Text style={{ fontFamily: font.displayHeavy, fontSize: 11.5, letterSpacing: 1, color: '#fff' }}>YOUR PICK</Text> : <P muted style={{ fontSize: 12.5 }}>{showSplit ? `${pct}%` : `+${o.points}`}</P>}
      </Row>
      <View>
        {live ? <LiveTag kind={live} /> : null}
        <Text numberOfLines={2} style={{ fontFamily: font.displayHeavy, fontSize: 19, lineHeight: 21, color: mine ? '#fff' : c.text, textTransform: 'uppercase', textDecorationLine: strike ? 'line-through' : 'none' }}>{o.label}</Text>
        {who.length ? <P muted numberOfLines={1} style={{ fontSize: 12 }}>{who.join(', ')}</P> : null}
      </View>
    </Pressable>
  );
}

function OptionRowView({ o, chosen, dim, right, pct, who, locked, showSplit, compact, muted, hidePoints, onPress, live, strike }: OptState & { o: OptionRow; locked: boolean; showSplit: boolean; compact?: boolean; muted?: boolean; hidePoints?: boolean; onPress: () => void }) {
  const mine = chosen && !locked;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: chosen, disabled: locked }}
      accessibilityLabel={`${o.label}${chosen ? ', your pick' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [{ borderRadius: 6, borderWidth: chosen || right || live ? 2 : 1, borderColor: right || live === 'confirmed' ? c.good : live === 'early' ? c.gold : chosen ? c.primary : c.border, backgroundColor: mine ? c.fill : c.surfaceAlt, overflow: 'hidden', opacity: dim ? 0.45 : 1 }, pressed && !locked && { opacity: 0.85 }]}
    >
      {showSplit ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: right ? c.goodSoft : chosen ? c.primarySoft : 'rgba(244,238,227,0.06)' }} /> : null}
      <Row style={{ paddingHorizontal: space(3), paddingVertical: compact ? space(2.25) : space(3), justifyContent: 'space-between' }}>
        <Row gap={2.5} style={{ flex: 1 }}>
          {right ? <Ionicons name="checkmark-circle" size={18} color={c.good} /> : chosen ? <Ionicons name="checkmark-circle" size={18} color={mine ? '#fff' : c.primary} /> : <Ionicons name="radio-button-off" size={18} color={c.faint} />}
          <View style={{ flex: 1 }}>
            <P numberOfLines={compact ? 1 : undefined} style={{ ...(compact ? { fontSize: 14, color: muted ? c.muted : c.text } : {}), ...(mine ? { color: '#fff', fontFamily: font.bodySemi } : {}), ...(strike ? { textDecorationLine: 'line-through' as const } : {}) }}>{o.label}</P>
            {who.length ? <P muted numberOfLines={2} style={{ fontSize: 12 }}>{who.join(', ')}</P> : null}
            {live ? <LiveTag kind={live} /> : null}
          </View>
        </Row>
        {mine ? <Text style={{ fontFamily: font.displayHeavy, fontSize: 11.5, letterSpacing: 1, color: '#fff' }}>YOUR PICK</Text> : showSplit ? <P muted style={{ fontSize: 12.5 }}>{pct}%</P> : hidePoints && !o.is_catch_all ? null : <P muted style={{ fontSize: 12.5 }}>+{o.points}</P>}
      </Row>
    </Pressable>
  );
}

/** What the results pages say so far, during the show. */
function LiveTag({ kind }: { kind: 'confirmed' | 'early' }) {
  const color = kind === 'confirmed' ? c.good : c.gold;
  return (
    <Row gap={1} style={{ marginTop: 2 }}>
      <Ionicons name={kind === 'confirmed' ? 'checkmark-done' : 'radio'} size={12} color={color} />
      <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 0.6, color, textTransform: 'uppercase' }}>{kind === 'confirmed' ? 'Confirmed' : 'Early · 1 source'}</Text>
    </Row>
  );
}

function Points({ value }: { value: number }) {
  const color = value > 0 ? c.good : value < 0 ? c.bad : c.muted;
  return <Text style={{ fontFamily: font.displayHeavy, fontSize: 20, color }}>{value > 0 ? `+${value}` : value}</Text>;
}

function MyResult({ score, rank, of, questions, showTitle }: { score: ScoreRow; rank: number; of: number; questions: QuestionRow[]; showTitle: string }) {
  const live = score.breakdown.filter((b) => !b.void);
  const bestPick = useMemo(() => [...live].filter((b) => b.correct).sort((a, b) => a.share - b.share || b.points - a.points)[0], [live]);
  const q = bestPick && questions.find((x) => x.id === bestPick.questionId);
  const o = q?.options.find((x) => x.id === bestPick.optionId);
  return (
    <Receipt
      showTitle={showTitle}
      total={score.points}
      rank={rank}
      of={of}
      correct={live.filter((b) => b.correct).length}
      picks={live.length}
      perfect={live.length >= 3 && live.every((b) => b.correct)}
      best={q && o ? { prompt: q.prompt, answer: o.label, share: bestPick!.share, points: bestPick!.points } : null}
    />
  );
}
