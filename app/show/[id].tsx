import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAllPicks, useClearPick, useGroup, useLeagueScores, useMyGroups, useMyPicks, useQuestions, useReveal, useReveals, useShow, useSubmitPick } from '@/lib/data';
import { rpc } from '@/lib/api';
import { Button, Card, Chip, Disclaimer, Empty, ErrorText, H1, H2, Label, Loading, P, Row, Screen } from '@/components/ui';
import { Receipt } from '@/components/Receipt';
import { countdown, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type OptionRow, type PickRow, type QuestionRow, type ScoreRow } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

type League = 'global' | string;

export default function ShowScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const show = useShow(id);
  const questions = useQuestions(id);
  const mine = useMyPicks(id);
  const reveals = useReveals();
  const reveal = useReveal();
  const groups = useMyGroups();
  const { profile, userId } = useAuth();
  const [now, setNow] = useState(Date.now());
  const [league, setLeague] = useState<League>('global');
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

  if (show.isLoading || questions.isLoading) return <Loading />;
  if (!s) return <Screen><Empty title="Card not found" /></Screen>;

  const myPicks = new Map((mine.data ?? []).map((p) => [p.question_id, p]));
  const qs = questions.data ?? [];
  const picked = qs.filter((q) => myPicks.has(q.id)).length;
  const myLock = [...myPicks.values()].find((p) => p.is_lock);
  const taped = !!s.taping_starts_at && s.taping_starts_at < s.starts_at;
  const showScores = (scores.data ?? []).filter((r) => r.show_id === s.id);
  const myScore = showScores.find((r) => r.user_id === userId);
  const names = new Map((groupInfo.data?.members ?? []).map((m) => [m.user_id, m.profiles?.display_name ?? 'Someone']));

  return (
    <Screen>
      <Stack.Screen options={{ title: SHOW_KIND_LABEL[s.kind] }} />
      <View style={{ gap: space(1.5) }}>
        <Label color={s.kind === 'ple' ? c.lock : c.muted}>{when(s.starts_at)}</Label>
        <H1>{s.title}</H1>
        {!locked ? (
          <P style={{ color: c.primary }}>Picks lock in {countdown(s.locks_at, now)} · {picked}/{qs.length} picked {myLock ? '· Lock placed' : '· Lock not placed'}</P>
        ) : settled ? (
          <P muted>Results confirmed</P>
        ) : (
          <P muted>Picks locked. Results are confirmed after the show — when two sources agree.</P>
        )}
        {taped && !locked ? <P style={{ color: c.lock }}>This show is pre-taped, so picks close when taping starts ({when(s.locks_at)}), not when it airs.</P> : null}
      </View>

      {!locked ? <HowItWorks /> : null}

      {locked && (groups.data?.length ?? 0) > 0 ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {groups.data!.map((g) => <Chip key={g.id} label={g.name} active={league === g.id} onPress={() => setLeague(g.id)} />)}
          <Chip label="Everyone" active={league === 'global'} onPress={() => setLeague('global')} />
        </Row>
      ) : null}

      {shielded ? (
        <Card tone="primary" style={{ alignItems: 'center', paddingVertical: space(8) }}>
          <Ionicons name="eye-off" size={36} color={c.primary} />
          <H2 style={{ textAlign: 'center' }}>Results are in</H2>
          <P muted style={{ textAlign: 'center' }}>Spoiler Shield is on. Nothing is shown until you tap — watch the show first if you haven’t.</P>
          <Button title="Reveal results" onPress={() => reveal.mutate(s.id)} loading={reveal.isPending} />
        </Card>
      ) : null}

      {settled && !shielded && myScore ? <MyResult score={myScore} rank={showScores.findIndex((r) => r.user_id === userId) + 1} of={showScores.length} questions={qs} showTitle={s.title} /> : null}

      {qs.length === 0 ? <Empty title="Card coming soon" body="Questions appear as matches are confirmed." /> : null}
      {qs.map((q) => (
        <QuestionCard
          key={q.id}
          showId={s.id}
          q={q}
          pick={myPicks.get(q.id)}
          myLockQuestion={myLock?.question_id}
          locked={locked}
          revealResults={settled && !shielded}
          split={split.data?.filter((x) => x.question_id === q.id)}
          groupPicks={league !== 'global' ? (allPicks.data ?? []).filter((p) => p.question_id === q.id && names.has(p.user_id)) : []}
          names={names}
          breakdown={myScore?.breakdown.find((b) => b.questionId === q.id)}
        />
      ))}
      <Disclaimer />
    </Screen>
  );
}

function HowItWorks() {
  return (
    <Card>
      <P muted>
        Tap an answer to pick. Picks are hidden from everyone until the bell. <P style={{ color: c.text }}>Bold Call:</P> the fewer of your group who get it right, the more it’s worth.{' '}
        <P style={{ color: c.lock }}>Lock</P> one pick per card for double points — but a wrong Lock costs you, and “safe” picks cost the most.
      </P>
    </Card>
  );
}

function QuestionCard({ showId, q, pick, myLockQuestion, locked, revealResults, split, groupPicks, names, breakdown }: {
  showId: string;
  q: QuestionRow;
  pick?: PickRow;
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

  function choose(o: OptionRow) {
    if (locked) return;
    if (pick?.option_id === o.id) clear.mutate(q.id);
    else submit.mutate({ questionId: q.id, optionId: o.id, isLock });
  }

  const pickedOption = q.options.find((o) => o.id === pick?.option_id);
  return (
    <Card tone={isLock ? 'lock' : undefined} style={voided ? { opacity: 0.6 } : undefined}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <P style={{ fontFamily: font.bodySemi, flex: 1 }}>{q.prompt}</P>
        {isLock ? <Label color={c.lock}>Lock</Label> : null}
        {revealResults && breakdown ? <Points value={breakdown.points} /> : null}
      </Row>
      {voided ? <P muted>Void — {q.void_reason ?? 'did not happen'}. No points either way{isLock ? '; your Lock is refunded' : ''}.</P> : null}
      <View style={{ gap: space(2) }}>
        {q.options.map((o) => {
          const chosen = pick?.option_id === o.id;
          const right = revealResults && q.correct_option_ids.includes(o.id);
          const count = Number(split?.find((x) => x.option_id === o.id)?.picks ?? 0);
          const pct = total ? Math.round((count / total) * 100) : 0;
          const who = groupPicks.filter((p) => p.option_id === o.id).map((p) => names.get(p.user_id)).filter(Boolean);
          return (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              accessibilityState={{ selected: chosen, disabled: locked }}
              onPress={() => choose(o)}
              style={{ borderRadius: radius.md, borderWidth: 1, borderColor: right ? c.good : chosen ? c.primary : c.border, backgroundColor: chosen ? c.primarySoft : c.surfaceAlt, overflow: 'hidden' }}
            >
              {locked && total ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: right ? c.goodSoft : 'rgba(255,255,255,0.05)' }} /> : null}
              <Row style={{ padding: space(3), justifyContent: 'space-between' }}>
                <Row gap={2} style={{ flex: 1 }}>
                  {right ? <Ionicons name="checkmark-circle" color={c.good} size={18} /> : chosen ? <Ionicons name="radio-button-on" color={c.primary} size={18} /> : <Ionicons name="radio-button-off" color={c.faint} size={18} />}
                  <View style={{ flex: 1 }}>
                    <P>{o.label}</P>
                    {who.length ? <P muted style={{ fontSize: 12 }} numberOfLines={2}>{who.join(', ')}</P> : null}
                  </View>
                </Row>
                <P muted style={{ fontSize: 13 }}>{locked && total ? `${pct}%` : `+${o.points}`}</P>
              </Row>
            </Pressable>
          );
        })}
      </View>
      {!locked && pick && q.lockable ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <P muted style={{ fontSize: 12, flex: 1 }}>
            {isLock
              ? `Locked: ×2 if right, −${Math.max(5, pickedOption?.lock_penalty ?? 5)} if wrong.`
              : myLockQuestion
                ? 'Move your Lock here?'
                : `Lock it: ×2 if right, −${Math.max(5, pickedOption?.lock_penalty ?? 5)} if wrong.`}
          </P>
          <Button small variant={isLock ? 'secondary' : 'ghost'} title={isLock ? 'Unlock' : 'Lock it'} onPress={() => submit.mutate({ questionId: q.id, optionId: pick.option_id, isLock: !isLock })} />
        </Row>
      ) : null}
      {revealResults && breakdown && breakdown.correct && breakdown.share <= 0.25 ? <P style={{ color: c.lock, fontSize: 13 }}>Bold Call — only {Math.round(breakdown.share * 100)}% picked this.</P> : null}
      {q.admin_confirm_only && !locked ? <P muted style={{ fontSize: 12 }}>Confirmed by hand after the show.</P> : null}
      <ErrorText error={submit.error ?? clear.error} />
    </Card>
  );
}

function Points({ value }: { value: number }) {
  const color = value > 0 ? c.good : value < 0 ? c.bad : c.muted;
  return <P style={{ color, fontFamily: font.bodySemi }}>{value > 0 ? `+${value}` : value}</P>;
}

function MyResult({ score, rank, of, questions, showTitle }: { score: ScoreRow; rank: number; of: number; questions: QuestionRow[]; showTitle: string }) {
  const best = useMemo(() => [...score.breakdown].filter((b) => b.correct).sort((a, b) => a.share - b.share)[0], [score]);
  const q = best && questions.find((x) => x.id === best.questionId);
  const o = q?.options.find((x) => x.id === best.optionId);
  return (
    <View style={{ gap: space(3) }}>
      <Card tone="primary">
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Label>Your score</Label>
            <H1 style={{ color: c.primary }}>{score.points} pts</H1>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Label>Rank</Label>
            <H1>#{rank}<P muted> / {of}</P></H1>
          </View>
        </Row>
        <P muted>{score.correct} correct · {score.bold_correct} bold calls</P>
      </Card>
      {q && o ? <Receipt showTitle={showTitle} prompt={q.prompt} answer={o.label} share={best!.share} points={best!.points} /> : null}
    </View>
  );
}
