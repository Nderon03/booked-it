import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAllPicks, useClearPick, useGroup, useLeagueScores, useMatches, useMyGroups, useMyPicks, useQuestions, useReveal, useReveals, useShow, useSubmitPick } from '@/lib/data';
import { rpc } from '@/lib/api';
import { Button, Card, Chip, Disclaimer, Display, Empty, ErrorText, H2, Label, LoadError, Loading, P, Pill, ProgressBar, Row, Screen, Strong } from '@/components/ui';
import { Receipt } from '@/components/Receipt';
import { countdown, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type MatchRow, type OptionRow, type PickRow, type QuestionRow, type ScoreRow } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { MATCH_TYPES, isFieldMatch } from '@game/matchTypes.ts';
import { brandColor, c, font, radius, space } from '@/theme/tokens';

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
    return [...out.filter((x) => x.key !== '__show__'), ...out.filter((x) => x.key === '__show__')];
  }, [questions.data, matches.data]);

  if (show.isLoading || questions.isLoading) return <Loading />;
  if (show.isError || questions.isError) return <LoadError error={show.error ?? questions.error} onRetry={() => { show.refetch(); questions.refetch(); }} />;
  if (!s) return <Screen><Empty title="Card not found" icon="help-circle-outline" /></Screen>;

  const myPicks = new Map((mine.data ?? []).map((p) => [p.question_id, p]));
  const qs = questions.data ?? [];
  const openQs = qs.filter((q) => q.status !== 'void');
  const picked = openQs.filter((q) => myPicks.has(q.id)).length;
  const myLock = [...myPicks.values()].find((p) => p.is_lock);
  // questions added after you started picking get a NEW tag
  const firstPickAt = [...myPicks.values()].reduce<string | null>((min, p) => (!min || p.picked_at < min ? p.picked_at : min), null);
  const kickoffClose = !locked && !!s.locked_early_at && Date.parse(s.locked_early_at) < Date.parse(s.starts_at) && (matches.data ?? []).some((m) => m.is_kickoff);
  const taped = !!s.taping_starts_at && s.taping_starts_at < s.starts_at;
  const showScores = (scores.data ?? []).filter((r) => r.show_id === s.id);
  const myScore = showScores.find((r) => r.user_id === userId);
  const names = new Map((groupInfo.data?.members ?? []).map((m) => [m.user_id, m.profiles?.display_name ?? 'Someone']));
  const color = brandColor(s.kind);

  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />

      <View style={{ gap: space(3) }}>
        <Label color={color}>{SHOW_KIND_LABEL[s.kind]} · {when(s.starts_at)}</Label>
        <Display>{s.title}</Display>
        <Row style={{ flexWrap: 'wrap' }}>
          {!locked ? <Pill label={`${taped ? 'Closes' : 'Bell'} in ${countdown(s.locks_at, now)}`} icon="notifications-outline" color={c.primary} /> : null}
          {taped && !locked ? <Pill label="Pre-taped" icon="videocam-outline" color={c.gold} /> : null}
          {kickoffClose ? <Pill label="Closes at the Kickoff" icon="alarm-outline" color={c.gold} /> : null}
          {locked && !settled ? <Pill label="Picks locked" icon="lock-closed" color={c.muted} /> : null}
          {settled ? <Pill label="Results confirmed" icon="checkmark-circle" color={c.good} /> : null}
          {!locked && openQs.length ? <Pill label={myLock ? 'Lock placed' : 'Lock unused'} icon={myLock ? 'lock-closed' : 'lock-open-outline'} color={myLock ? c.gold : c.faint} /> : null}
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
        {taped && !locked ? <P muted style={{ fontSize: 13 }}>This show is taped ahead of time, so picks close when taping starts ({when(s.locks_at)}), not when it airs.</P> : null}
        {kickoffClose ? <P muted style={{ fontSize: 13 }}>There’s a Kickoff match before the main show, so the whole card closes when the Kickoff starts ({when(s.locks_at)}).</P> : null}
        {locked && !settled ? <P muted style={{ fontSize: 13 }}>Results are confirmed after the show, once two independent sources agree.</P> : null}
      </View>

      {showHelp ? <HowItWorks /> : null}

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
          <P muted style={{ textAlign: 'center', maxWidth: 320 }}>Spoiler Shield is on — nothing is shown until you tap. Watch the show first if you haven’t.</P>
          <Button title="Reveal results" icon="eye-outline" onPress={() => reveal.mutate(s.id)} loading={reveal.isPending} />
        </Card>
      ) : null}

      {settled && !shielded && myScore ? <MyResult score={myScore} rank={showScores.findIndex((r) => r.user_id === userId) + 1} of={showScores.length} questions={qs} showTitle={s.title} /> : null}

      {qs.length === 0 ? <Empty icon="hourglass-outline" title="Card coming soon" body="The card fills in automatically as WWE announces matches — usually 1–3 days before the show. Check back, or watch for the “New card” notification." /> : null}

      {sections.map((sec) => {
        const blockProps = (q: QuestionRow, i: number) => ({
          first: i === 0,
          showId: s.id,
          q,
          match: sec.match,
          pick: myPicks.get(q.id),
          isNew: !locked && !!firstPickAt && !!q.created_at && q.created_at > firstPickAt && !myPicks.has(q.id),
          myLockQuestion: myLock?.question_id,
          locked,
          revealResults: settled && !shielded,
          split: split.data?.filter((x) => x.question_id === q.id),
          groupPicks: league !== 'global' ? (allPicks.data ?? []).filter((p) => p.question_id === q.id && names.has(p.user_id)) : [],
          names,
          breakdown: myScore?.breakdown.find((b) => b.questionId === q.id),
        });
        return (
          <View key={sec.key} style={{ gap: space(2.5) }}>
            {sec.match ? <MatchHeader match={sec.match} /> : <ShowPropsHeader />}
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
      <Disclaimer />
    </Screen>
  );
}

function HowItWorks() {
  const rows: [string, string, string][] = [
    ['hand-left-outline', 'Pick', 'Tap an answer. Nobody sees your picks until the bell.'],
    ['trending-up-outline', 'Bold Call', 'The fewer people who made your pick, the more it’s worth when it lands: ×1 if everyone had it, ×2.5 at 1 in 4, up to ×3 for a blinder. Long shots that land make up for the ones that miss.'],
    ['lock-closed-outline', 'Lock', 'One per card: ×2 if right, up to ×3 if hardly anyone else made that pick. Nothing lost if wrong — except on “safe bets” like “no cash-in tonight”, which cost points if they miss. No single pick can be worth more than ×5.'],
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
  title_changes_count: 'Title changes', any_dq: 'Any DQ', mitb_cash_in: 'Cash-in', mitb_cash_in_success: 'Cash-in wins', futures_winner: 'Pick',
};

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
      else setEditing(false);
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
              <P muted style={{ fontSize: 13, width: 92 }} numberOfLines={1}>{STEP_LABEL[q.kind] ?? 'Pick'}</P>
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
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: on ? c.text : done ? c.muted : c.faint }}>{STEP_LABEL[qq.kind] ?? `Q${i + 1}`}</Text>
              {picks.get(qq.id)?.is_lock ? <Ionicons name="lock-closed" size={11} color={c.gold} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <Animated.View style={{ opacity: fade, transform: [{ translateX: x }] }}>
        {renderBlock(q, onPicked(step))}
      </Animated.View>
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

/** Fight-card header: "A  vs  B" with title / stipulation tags. */
function MatchHeader({ match }: { match: MatchRow }) {
  const rumble = isFieldMatch(match.stipulation);
  return (
    <View style={{ gap: space(1.5), paddingHorizontal: space(1) }}>
      <Row style={{ flexWrap: 'wrap' }} gap={1.5}>
        {match.is_title_match ? <Pill label={match.title_name ?? 'Title match'} icon="trophy" color={c.gold} /> : null}
        {STIP_LABEL[match.stipulation] ? <Pill label={STIP_LABEL[match.stipulation]} color={c.muted} /> : null}
        {match.is_kickoff ? <Pill label="Kickoff" color={c.muted} /> : null}
      </Row>
      {rumble ? (
        <Text style={headerStyle}>{match.name ?? STIP_LABEL[match.stipulation] ?? 'Match'}<Text style={{ color: c.faint, fontSize: 15 }}>  ·  {match.sides.length} {match.stipulation === 'rumble' ? 'announced' : 'in it'}</Text></Text>
      ) : (
        <Text style={headerStyle}>
          {match.sides.map((sd, i) => (
            <Text key={i}>
              {i > 0 ? <Text style={{ color: c.primary, fontSize: 16 }}>  VS  </Text> : null}
              {sd.label}
            </Text>
          ))}
        </Text>
      )}
    </View>
  );
}
const headerStyle = { fontFamily: font.displayHeavy, fontSize: 22, lineHeight: 26, color: c.text, textTransform: 'uppercase' as const };

function ShowPropsHeader() {
  return (
    <View style={{ gap: space(1.5), paddingHorizontal: space(1) }}>
      <Pill label="Show props" icon="sparkles-outline" color={c.futures} />
      <Text style={headerStyle}>Around the show</Text>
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

function QuestionBlock({ showId, q, match, first, pick, isNew, myLockQuestion, locked, revealResults, split, groupPicks, names, breakdown, onPicked }: {
  onPicked?: () => void;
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
  const total = (split ?? []).reduce((a, b) => a + Number(b.picks), 0);
  const isLock = !!pick?.is_lock;
  const voided = revealResults && q.status === 'void';
  const pickedOption = q.options.find((o) => o.id === pick?.option_id);
  const penalty = pickedOption?.lock_penalty ?? 0;
  const ifWrong = penalty > 0 ? `−${penalty} if wrong (a safe bet costs if it misses)` : 'nothing lost if wrong';

  const buzz = (strong = false) => {
    if (Platform.OS !== 'web') (strong ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium) : Haptics.selectionAsync()).catch(() => {});
  };
  function choose(o: OptionRow) {
    if (locked) return;
    buzz();
    if (pick?.option_id === o.id) clear.mutate(q.id);
    else {
      submit.mutate({ questionId: q.id, optionId: o.id, isLock });
      onPicked?.();
    }
  }

  const optionState = (o: OptionRow) => {
    const count = Number(split?.find((x) => x.option_id === o.id)?.picks ?? 0);
    return {
      chosen: pick?.option_id === o.id,
      right: revealResults && q.correct_option_ids.includes(o.id),
      pct: total ? Math.round((count / total) * 100) : 0,
      who: groupPicks.filter((p) => p.option_id === o.id).map((p) => names.get(p.user_id)).filter(Boolean) as string[],
    };
  };

  // two-way winner question → versus tiles; "No winner" stays as a small row
  const sideOptions = q.kind === 'winner' && match && match.sides.length === 2 ? q.options.filter((o) => match.sides.some((sd) => sd.label === o.label)) : [];
  const versus = sideOptions.length === 2;
  const rest = versus ? q.options.filter((o) => !sideOptions.includes(o)) : q.options;
  // long lists of names (Rumble entrants) sit in a two-column grid
  const grid = !versus && rest.filter((o) => !o.is_catch_all).length >= 5 && rest.every((o) => o.is_catch_all || o.label.length <= 20);

  return (
    <View style={{ padding: space(4), gap: space(3), borderTopWidth: first ? 0 : 1, borderTopColor: c.border, opacity: voided ? 0.55 : 1 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }} gap={3}>
        <View style={{ flex: 1 }}>
          <Strong style={{ fontSize: 15.5 }}>{shortPrompt(q, match)}</Strong>
          {grid && !locked ? <P faint style={{ fontSize: 12.5 }}>+{q.options.find((o) => !o.is_catch_all)?.points} each · surprise +{q.options.find((o) => o.is_catch_all)?.points ?? 0}</P> : null}
        </View>
        {isNew ? <Pill label="New" icon="sparkles" color={c.primary} solid /> : null}
        {isLock ? <Pill label="Lock" icon="lock-closed" color={c.gold} solid /> : null}
        {revealResults && breakdown ? <Points value={breakdown.points} /> : null}
      </Row>
      {voided ? <P muted style={{ fontSize: 13 }}>Void — {q.void_reason ?? 'did not happen'}. No points either way{isLock ? '; your Lock is refunded' : ''}.</P> : null}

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

      {rest.length && grid ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {rest.map((o) => (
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
              onPress={() => { buzz(true); submit.mutate({ questionId: q.id, optionId: pick.option_id, isLock: !isLock }); }}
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
          <P style={{ color: c.gold, fontSize: 13 }}>{breakdown.share <= 0.1 ? 'Blinder' : 'Bold Call'} — only {Math.max(1, Math.round(breakdown.share * 100))}% picked this.</P>
        </Row>
      ) : null}
      {q.admin_confirm_only && !locked ? <P faint style={{ fontSize: 12 }}>Confirmed by hand after the show.</P> : null}
      <ErrorText error={submit.error ?? clear.error} />
    </View>
  );
}

interface OptState { chosen: boolean; right: boolean; pct: number; who: string[] }

function VersusTile({ o, chosen, right, pct, who, locked, showSplit, onPress }: OptState & { o: OptionRow; locked: boolean; showSplit: boolean; onPress: () => void }) {
  const border = right ? c.good : chosen ? c.primary : c.border;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: chosen, disabled: locked }}
      onPress={onPress}
      style={({ pressed }) => [{ flex: 1, minHeight: 92, borderRadius: radius.md, borderWidth: chosen || right ? 2 : 1, borderColor: border, backgroundColor: chosen && !locked ? c.primarySoft : c.surfaceAlt, padding: space(3), justifyContent: 'space-between', overflow: 'hidden' }, pressed && !locked && { opacity: 0.85 }]}
    >
      {showSplit ? <View style={{ position: 'absolute', left: 0, bottom: 0, right: 0, height: `${pct}%`, backgroundColor: right ? c.goodSoft : chosen ? c.primarySoft : 'rgba(244,238,227,0.06)' }} /> : null}
      <Row style={{ justifyContent: 'space-between' }}>
        {right ? <Ionicons name="checkmark-circle" size={18} color={c.good} /> : chosen ? <Ionicons name="checkmark-circle" size={18} color={c.primary} /> : <Ionicons name="radio-button-off" size={18} color={c.faint} />}
        <P muted style={{ fontSize: 12.5 }}>{showSplit ? `${pct}%` : `+${o.points}`}</P>
      </Row>
      <View>
        <Text numberOfLines={2} style={{ fontFamily: font.display, fontSize: 19, lineHeight: 21, color: c.text, textTransform: 'uppercase' }}>{o.label}</Text>
        {who.length ? <P muted numberOfLines={1} style={{ fontSize: 12 }}>{who.join(', ')}</P> : null}
      </View>
    </Pressable>
  );
}

function OptionRowView({ o, chosen, right, pct, who, locked, showSplit, compact, muted, hidePoints, onPress }: OptState & { o: OptionRow; locked: boolean; showSplit: boolean; compact?: boolean; muted?: boolean; hidePoints?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: chosen, disabled: locked }}
      onPress={onPress}
      style={({ pressed }) => [{ borderRadius: radius.md, borderWidth: chosen || right ? 2 : 1, borderColor: right ? c.good : chosen ? c.primary : c.border, backgroundColor: chosen && !locked ? c.primarySoft : c.surfaceAlt, overflow: 'hidden' }, pressed && !locked && { opacity: 0.85 }]}
    >
      {showSplit ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: right ? c.goodSoft : chosen ? c.primarySoft : 'rgba(244,238,227,0.06)' }} /> : null}
      <Row style={{ paddingHorizontal: space(3), paddingVertical: compact ? space(2.25) : space(3), justifyContent: 'space-between' }}>
        <Row gap={2.5} style={{ flex: 1 }}>
          {right ? <Ionicons name="checkmark-circle" size={18} color={c.good} /> : chosen ? <Ionicons name="checkmark-circle" size={18} color={c.primary} /> : <Ionicons name="radio-button-off" size={18} color={c.faint} />}
          <View style={{ flex: 1 }}>
            <P numberOfLines={compact ? 1 : undefined} style={compact ? { fontSize: 14, color: muted ? c.muted : c.text } : undefined}>{o.label}</P>
            {who.length ? <P muted numberOfLines={2} style={{ fontSize: 12 }}>{who.join(', ')}</P> : null}
          </View>
        </Row>
        {showSplit ? <P muted style={{ fontSize: 12.5 }}>{pct}%</P> : hidePoints && !o.is_catch_all ? null : <P muted style={{ fontSize: 12.5 }}>+{o.points}</P>}
      </Row>
    </Pressable>
  );
}

function Points({ value }: { value: number }) {
  const color = value > 0 ? c.good : value < 0 ? c.bad : c.muted;
  return <Text style={{ fontFamily: font.displayHeavy, fontSize: 20, color }}>{value > 0 ? `+${value}` : value}</Text>;
}

function MyResult({ score, rank, of, questions, showTitle }: { score: ScoreRow; rank: number; of: number; questions: QuestionRow[]; showTitle: string }) {
  const best = useMemo(() => [...score.breakdown].filter((b) => b.correct).sort((a, b) => a.share - b.share)[0], [score]);
  const q = best && questions.find((x) => x.id === best.questionId);
  const o = q?.options.find((x) => x.id === best.optionId);
  const medal = rank === 1 ? c.gold : rank === 2 ? c.silver : rank === 3 ? c.bronze : c.muted;
  return (
    <View style={{ gap: space(3) }}>
      <Card style={{ gap: space(3) }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Label>Your night</Label>
            <Display style={{ color: c.text }}>{score.points}<Text style={{ fontSize: 20, color: c.muted }}> pts</Text></Display>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Label>Rank</Label>
            <Display style={{ color: medal }}>#{rank}<Text style={{ fontSize: 20, color: c.muted }}> of {of}</Text></Display>
          </View>
        </Row>
        <Row gap={4}>
          <Row gap={1.5}><Ionicons name="checkmark-circle" size={15} color={c.good} /><P muted style={{ fontSize: 13 }}>{score.correct} correct</P></Row>
          <Row gap={1.5}><Ionicons name="flame" size={15} color={c.gold} /><P muted style={{ fontSize: 13 }}>{score.bold_correct} bold calls</P></Row>
        </Row>
      </Card>
      {q && o ? <Receipt showTitle={showTitle} prompt={q.prompt} answer={o.label} share={best!.share} points={best!.points} /> : null}
    </View>
  );
}
