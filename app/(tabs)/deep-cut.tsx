/**
 * DEEP CUT — the daily WWE trivia game. Seven "name one…" questions; the fewer players who give
 * the same correct answer, the more it's worth. Lives at /deep-cut; everything game-specific is
 * in src/deepcut so it could be lifted into its own app later.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeButton, WithHome } from '@/components/HomeButton';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Button, Card, Chip, Display, Empty, H1, Label, LoadError, Loading, P, Pill, ProgressBar, Row, Screen, SectionHeader, Strong } from '@/components/ui';
import { deepCutUrl, shareMessage, useDeepCutPeople, useDeepCutResults, useDeepCutSubmit, useDeepCutToday, useDeepCutWeek } from '@/deepcut/api';
import { useMyGroups } from '@/lib/data';
import { DIFFICULTY_LABEL, exactPerson, rarity, rarityLabel, searchPeople, share, shareText, type Results, type SubmitResult, type Today, type TodayQuestion, type Top } from '@/deepcut/logic';
import { Splash } from '@/deepcut/Splash';
import { pop, thud } from '@/lib/sound';
import { useConfirm } from '@/components/Confirm';
import { useQuery } from '@tanstack/react-query';
import { rpc } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

const tap = (strong = false) => {
  if (Platform.OS !== 'web') (strong ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync()).catch(() => {});
};
const DIFF_COLOR: Record<string, string> = { easy: c.good, medium: c.gold, hard: c.primary };

export default function DeepCut() {
  const today = useDeepCutToday();
  const [started, setStarted] = useState(false);
  const [last, setLast] = useState<{ q: TodayQuestion; r: SubmitResult } | null>(null);

  if (today.isLoading) return <WithHome><Loading /></WithHome>;
  if (today.isError || !today.data) return <WithHome><LoadError error={today.error} onRetry={() => today.refetch()} /></WithHome>;
  const t = today.data;
  if (!t.questions.length) return <WithHome><Screen><Empty icon="help-circle-outline" title="No questions yet" body="Today's DEEP CUT is being set up. Check back in a few minutes." /></Screen></WithHome>;

  const answered = t.questions.filter((q) => q.mine).length;
  const next = t.questions.find((q) => !q.mine);
  const refresh = <RefreshControl refreshing={today.isRefetching} onRefresh={() => { today.refetch(); }} tintColor={c.muted} />;

  return (
    <Screen refreshControl={refresh}>
      <Header today={t} />
      {last ? (
        <Answered key={last.q.slot} day={t.day} q={last.q} r={last.r} onNext={() => { setLast(null); today.refetch(); }} isLast={!next} />
      ) : !next ? (
        <Final />
      ) : answered === 0 && !started ? (
        <>
          <IntroCard players={t.players} onStart={() => { tap(); setStarted(true); }} />
          <Yesterday day={t.day} />
        </>
      ) : (
        <Ask key={next.slot} q={next} total={t.questions.length} onAnswered={(r) => setLast({ q: next, r })} />
      )}
    </Screen>
  );
}

function Header({ today }: { today: Today }) {
  const insets = useSafeAreaInsets();
  const day = new Date(today.day + 'T12:00:00Z').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <View style={{ gap: space(3), paddingTop: insets.top }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Row style={{ alignItems: 'center' }}><HomeButton /><Label color={c.gold}>Daily trivia · {day}</Label></Row>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 44, color: c.text, letterSpacing: 1, lineHeight: 46, transform: [{ skewX: '-6deg' }], textShadowColor: 'rgba(168,139,250,0.45)', textShadowRadius: 16 }}>DEEP CUT</Text>
        </View>
        <Pill label={`${today.players} playing`} icon="people" color={c.muted} />
      </Row>
      <Row gap={1.5}>
        {today.questions.map((q) => {
          const col = !q.mine ? c.raised : !q.mine.correct ? c.bad : rarity(q.mine.points, q.bonus) >= 0.7 ? '#A88BFA' : c.good;
          return <View key={q.slot} style={{ flex: q.bonus ? 1.6 : 1, height: 8, borderRadius: 4, backgroundColor: col, borderWidth: q.bonus ? 1 : 0, borderColor: c.gold }} />;
        })}
      </Row>
    </View>
  );
}

function IntroCard({ players, onStart }: { players: number; onStart: () => void }) {
  const rules: [React.ComponentProps<typeof Ionicons>['name'], string][] = [
    ['list', 'Seven questions. Each one asks you to name anyone who fits.'],
    ['trending-up', 'Every correct answer scores. The fewer players who said the same name, the more it’s worth.'],
    ['star', 'Question 7 is the Deep Cut: a hard one worth double.'],
    ['ribbon', 'One go at each. New questions every day at midnight (UK).'],
  ];
  return (
    <Card style={{ gap: space(4), padding: space(5) }}>
      <H1>Think past the obvious.</H1>
      <P muted>Anyone can say Hulk Hogan. The points are in the names nobody else remembers.</P>
      <View style={{ gap: space(3) }}>
        {rules.map(([icon, text]) => (
          <Row key={text} gap={3} style={{ alignItems: 'flex-start' }}>
            <Ionicons name={icon} size={18} color={c.gold} style={{ marginTop: 2 }} />
            <P style={{ flex: 1 }}>{text}</P>
          </Row>
        ))}
      </View>
      <Button title="Start today's DEEP CUT" icon="flash" onPress={onStart} />
      {players ? <P faint style={{ textAlign: 'center', fontSize: 13 }}>{players} {players === 1 ? 'player has' : 'players have'} played today</P> : null}
    </Card>
  );
}

function Ask({ q, total, onAnswered }: { q: TodayQuestion; total: number; onAnswered: (r: SubmitResult) => void }) {
  const people = useDeepCutPeople();
  const submit = useDeepCutSubmit();
  const confirm = useConfirm();
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const hits = useMemo(() => (chosen ? [] : searchPeople(people.data ?? [], text)), [people.data, text, chosen]);
  const exact = useMemo(() => exactPerson(people.data ?? [], chosen ?? text), [people.data, chosen, text]);
  // no auto-focus: it would scroll the page (and pop the keyboard) before you've read the question

  const go = (answer: string | null) =>
    submit.mutate({ slot: q.slot, answer }, { onSuccess: (r) => { tap(r.correct); onAnswered(r); } });
  const unknown = text.trim().length >= 2 && !exact && !hits.length && !people.isLoading;

  return (
    <Card style={{ gap: space(4), padding: space(5) }} tone={q.bonus ? 'gold' : undefined}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Label>Question {q.slot} of {total}</Label>
        {q.bonus ? <Pill label="Deep Cut · double points" icon="star" color={c.gold} solid /> : <Pill label={DIFFICULTY_LABEL[q.difficulty]} color={DIFF_COLOR[q.difficulty]} />}
      </Row>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, lineHeight: 33, color: c.text }}>{q.prompt}</Text>
      <P faint style={{ fontSize: 13 }}>{q.pool} correct answers. Pick one nobody else will.</P>

      <View style={{ gap: space(2) }}>
        <TextInput
          ref={input}
          value={chosen ?? text}
          onChangeText={(v) => { setChosen(null); setText(v); }}
          placeholder="Start typing a name…"
          placeholderTextColor={c.faint}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="go"
          onSubmitEditing={() => exact && go(exact.name)}
          accessibilityLabel="Your answer"
          style={{ fontFamily: font.bodySemi, fontSize: 18, color: c.text, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: exact ? c.gold : c.borderStrong, borderRadius: radius.md, paddingHorizontal: space(4), paddingVertical: space(3.5) }}
        />
        {hits.length ? (
          <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: c.border, overflow: 'hidden' }}>
            {hits.map((p, i) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => { tap(); setChosen(p.name); setText(p.name); }}
                style={({ pressed }) => ({ paddingHorizontal: space(4), paddingVertical: space(3), backgroundColor: pressed ? c.raised : c.surface, borderTopWidth: i ? 1 : 0, borderTopColor: c.border })}
              >
                <Strong>{p.name}</Strong>
              </Pressable>
            ))}
          </View>
        ) : null}
        {unknown ? <P faint style={{ fontSize: 13 }}>Not in our list of WWE names. Check the spelling, or try their ring name.</P> : null}
      </View>

      <Button title={exact ? `Lock in ${exact.name}` : 'Pick a name from the list'} icon="checkmark" disabled={!exact} loading={submit.isPending} onPress={() => exact && go(exact.name)} />
      <Button
        title="Pass"
        variant="ghost"
        small
        disabled={submit.isPending}
        onPress={async () => {
          if (await confirm({ title: 'Pass on this one?', message: 'You’ll score 0 for this question and can’t come back to it. A guess costs nothing. A wrong answer also scores 0.', confirmLabel: 'Pass', cancelLabel: 'Keep thinking', icon: 'play-skip-forward-outline' })) go(null);
        }}
      />
      {submit.error ? <P style={{ color: c.bad }}>{(submit.error as Error).message}</P> : null}
    </Card>
  );
}

function Answered({ day, q, r, onNext, isLast }: { day: string; q: TodayQuestion; r: SubmitResult; onNext: () => void; isLast: boolean }) {
  const [done, setDone] = useState(false);
  const rr = rarity(r.points, q.bonus);
  const label = r.correct ? rarityLabel(rr, true) : 'Not on the list';
  const passed = !r.name;
  return (
    <View style={{ gap: space(4) }}>
      {passed ? null : <Splash rarity={rr} correct={r.correct} points={r.points} label={label} onDone={() => setDone(true)} onImpact={() => (r.correct ? pop(rr) : thud())} />}
      <Card style={{ gap: space(3), padding: space(5) }} tone={r.correct ? 'good' : 'bad'}>
        <Label>{q.prompt}</Label>
        {r.correct ? (
          <>
            <Row style={{ justifyContent: 'space-between' }}>
              <Strong style={{ fontSize: 20 }}>{r.name}</Strong>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: c.gold }}>+{r.points}</Text>
            </Row>
            <P muted>{r.answered <= 1 ? `You’re the first to answer this today.` : `${share(r.share)} of today's players said ${r.name}.`}</P>
            {r.provisional ? <Provisional /> : null}
          </>
        ) : (
          <>
            <Strong style={{ fontSize: 20 }}>{passed ? 'Passed' : `${r.name} doesn’t count`}</Strong>
            {r.example ? <P muted>One that would have: {r.example}.</P> : null}
          </>
        )}
        <TopAnswers top={r.top} mine={r.correct ? r.name : null} />
        <AllAnswers day={day} slot={q.slot} pool={r.pool} mine={r.correct ? r.name : null} />
      </Card>
      <Button title={isLast ? 'See my results' : 'Next question'} icon="arrow-forward" onPress={onNext} variant={done || passed ? 'primary' : 'secondary'} />
    </View>
  );
}

/**
 * Every accepted answer, opened on demand: most-said first, then the ones only a few found,
 * then the ones nobody thought of (the deepest cuts). Your answer is highlighted.
 */
function AllAnswers({ day, slot, pool, mine }: { day: string; slot: number; pool: number; mine: string | null }) {
  const [open, setOpen] = useState(false);
  const all = useQuery({ queryKey: ['deepcut', 'all', day, slot], enabled: open, queryFn: () => rpc<{ name: string; count: number; share: number }[]>('deepcut_all_answers', { p_day: day, p_slot: slot }) });
  const groups = useMemo(() => {
    const a = all.data ?? [];
    return [
      { title: 'Most said', note: '15% or more', items: a.filter((x) => x.share >= 0.15), color: c.muted },
      { title: 'Found by a few', note: 'under 15%', items: a.filter((x) => x.count > 0 && x.share < 0.15), color: c.good },
      { title: 'Nobody said', note: 'the deepest cuts', items: a.filter((x) => x.count === 0), color: '#A88BFA' },
    ].filter((g) => g.items.length);
  }, [all.data]);
  return (
    <View style={{ gap: space(3) }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => { tap(); setOpen((o) => !o); }} hitSlop={6}>
        <Row gap={1.5}>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={c.gold} />
          <P style={{ fontSize: 13.5, color: c.gold }}>{open ? 'Hide answers' : `See all ${pool} accepted answers`}</P>
        </Row>
      </Pressable>
      {open ? (
        all.isLoading ? <P faint style={{ fontSize: 13 }}>Loading…</P> : all.isError ? <P style={{ color: c.bad, fontSize: 13 }}>{(all.error as Error).message}</P> : (
          <View style={{ gap: space(3) }}>
            {groups.map((g) => (
              <View key={g.title} style={{ gap: space(2) }}>
                <Row gap={2}><Label color={g.color}>{g.title}</Label><P faint style={{ fontSize: 11.5 }}>{g.note} · {g.items.length}</P></Row>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {g.items.map((x) => {
                    const me = x.name === mine;
                    return (
                      <View key={x.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: me ? c.gold : c.border, backgroundColor: me ? c.goldSoft : c.surfaceAlt }}>
                        <Text style={{ fontFamily: font.bodyMedium, fontSize: 12.5, color: me ? c.gold : c.text }}>{x.name}</Text>
                        {x.count ? <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: c.faint }}>{share(x.share)}</Text> : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )
      ) : null}
    </View>
  );
}

/** Early in the day there isn't a crowd to compare with yet — say so, and that it evens out. */
function Provisional() {
  return (
    <Row gap={2} style={{ alignItems: 'flex-start', backgroundColor: c.surfaceAlt, borderRadius: radius.sm, padding: space(3) }}>
      <Ionicons name="time-outline" size={16} color={c.muted} style={{ marginTop: 2 }} />
      <P faint style={{ flex: 1, fontSize: 13 }}>
        Early points are an estimate based on how obvious the answer is. Everyone’s score is recalculated from the whole day’s answers, so playing first never costs you. It’s final at midnight.
      </P>
    </Row>
  );
}

/** Yesterday's final score, now that everyone's played. */
function Yesterday({ day }: { day: string }) {
  const { userId } = useAuth();
  const prev = new Date(Date.parse(day + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10);
  const r = useQuery({ queryKey: ['deepcut', 'results', userId, prev], enabled: !!userId, queryFn: () => rpc<Results>('deepcut_results', { p_day: prev }) });
  if (!r.data || r.data.total == null) return null;
  const others = Math.max(0, r.data.players - 1);
  return (
    <Card style={{ gap: space(1) }}>
      <Label>Yesterday · final</Label>
      <Row style={{ justifyContent: 'space-between' }}>
        <Strong>{others ? `Beat ${r.data.beaten} of ${others} players · #${r.data.rank}` : 'You were the only player'}</Strong>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: c.gold }}>{r.data.total}</Text>
      </Row>
    </Card>
  );
}

function TopAnswers({ top, mine }: { top: Top | null; mine: string | null }) {
  if (!top?.length) return null;
  const max = Math.max(...top.map((t) => t.share));
  return (
    <View style={{ gap: space(2), marginTop: space(1) }}>
      <Label>Most said so far</Label>
      {top.map((t) => (
        <View key={t.name} style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <P style={{ fontSize: 14, color: t.name === mine ? c.gold : c.text }}>{t.name}{t.name === mine ? ' (you)' : ''}</P>
            <P faint style={{ fontSize: 13 }}>{share(t.share)}</P>
          </Row>
          <ProgressBar value={max ? t.share / max : 0} color={t.name === mine ? c.gold : c.muted} />
        </View>
      ))}
    </View>
  );
}

function Final() {
  const res = useDeepCutResults(true);
  const [copied, setCopied] = useState(false);
  if (res.isLoading) return <Loading />;
  if (res.isError || !res.data) return <LoadError error={res.error} onRetry={() => res.refetch()} />;
  const r: Results = res.data;
  const others = Math.max(0, r.players - 1);
  const pct = others ? Math.round((r.beaten / others) * 100) : 100;
  const tomorrow = untilMidnightUK();
  return (
    <View style={{ gap: space(5) }}>
      <Card tone="gold" style={{ gap: space(2), padding: space(5), alignItems: 'center' }}>
        <Label color={c.gold}>Today's score</Label>
        <Display style={{ fontSize: 64, lineHeight: 68 }}>{r.total ?? 0}</Display>
        <Strong style={{ textAlign: 'center' }}>{others ? `You beat ${r.beaten} of ${others} other ${others === 1 ? 'player' : 'players'} (${pct}%)` : 'You’re the first to finish today'}</Strong>
        <Row gap={2} style={{ marginTop: space(1) }}>
          <Pill label={`#${r.rank} today`} icon="podium" color={c.gold} />
          <Pill label={`${r.streak}-day streak`} icon="flame" color={c.primary} />
        </Row>
        <View style={{ width: '100%', marginTop: space(3) }}>
          <Button
            title={copied ? 'Copied. Paste it in the group chat' : 'Share my result'}
            icon="share-social"
            variant="gold"
            onPress={async () => { if ((await shareMessage(shareText(r, deepCutUrl()))) === 'copied') setCopied(true); }}
          />
        </View>
        <P faint style={{ fontSize: 12.5 }}>Points keep moving until midnight as more people play. Next DEEP CUT in {tomorrow}.</P>
      </Card>

      <View style={{ gap: space(3) }}>
        <SectionHeader title="Your answers" />
        {r.questions.map((q) => (
          <Card key={q.slot} style={{ gap: space(2) }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Label>{q.bonus ? 'Deep Cut ×2' : `Q${q.slot} · ${DIFFICULTY_LABEL[q.difficulty]}`}</Label>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 20, color: q.mine?.correct ? c.gold : c.faint }}>{q.mine?.correct ? `+${q.mine.points}` : '0'}</Text>
            </Row>
            <P>{q.prompt}</P>
            <Row gap={2}>
              <Ionicons name={q.mine?.correct ? 'checkmark-circle' : 'close-circle'} size={16} color={q.mine?.correct ? c.good : c.bad} />
              <P muted style={{ fontSize: 14, flex: 1 }}>{q.mine?.name ?? 'Passed'}{q.mine?.correct && q.mine.share != null ? ` · ${share(q.mine.share)} said this` : ''}</P>
            </Row>
            {q.deepest && q.deepest.name !== q.mine?.name ? <P faint style={{ fontSize: 13 }}>Deepest cut so far: {q.deepest.name}</P> : null}
            {q.mine || r.final ? <AllAnswers day={r.day} slot={q.slot} pool={q.pool} mine={q.mine?.correct ? q.mine.name : null} /> : null}
            {q.source ? <Pressable onPress={() => Linking.openURL(q.source)}><P faint style={{ fontSize: 12, textDecorationLine: 'underline' }}>Answers checked against Wikipedia</P></Pressable> : null}
          </Card>
        ))}
      </View>

      <WeekLeague />

      {r.leaders.length ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Today's top 10" />
          <Card style={{ gap: space(3) }}>
            {r.leaders.map((l, i) => (
              <Row key={`${l.name}-${i}`} gap={3}>
                <Text style={{ width: 22, fontFamily: font.displayHeavy, fontSize: 18, color: i === 0 ? c.gold : c.muted }}>{i + 1}</Text>
                <Avatar name={l.name} size={28} highlight={l.me} />
                <Strong style={{ flex: 1, color: l.me ? c.gold : c.text }} numberOfLines={1}>{l.name}{l.me ? ' (you)' : ''}</Strong>
                <Strong>{l.total}</Strong>
              </Row>
            ))}
          </Card>
        </View>
      ) : null}
    </View>
  );
}

/** This week's league: your best 5 days of 7 count. Everyone, or just one of your groups. */
function WeekLeague() {
  const groups = useMyGroups();
  const [scope, setScope] = useState<string | null>(null);
  const week = useDeepCutWeek(scope);
  const w = week.data && Array.isArray(week.data.leaders) ? week.data : null;
  const range = w ? `${new Date(w.week_start + 'T12:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })} – ${new Date(w.week_end + 'T12:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })}` : '';
  return (
    <View style={{ gap: space(3) }}>
      <SectionHeader title="This week" action={<P muted style={{ fontSize: 12.5 }}>{range}</P>} />
      {(groups.data?.length ?? 0) > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Chip label="Everyone" icon="globe-outline" active={scope === null} onPress={() => setScope(null)} />
          {groups.data!.map((g) => <Chip key={g.id} label={g.name} icon="people" active={scope === g.id} onPress={() => setScope(g.id)} />)}
        </ScrollView>
      ) : null}
      <Card style={{ gap: space(3) }}>
        {week.isLoading ? <P faint>Loading…</P> : !w || !w.leaders.length ? <P muted>No scores yet this week.</P> : (
          <>
            {w.leaders.map((l) => (
              <Row key={`${l.name}-${l.rank}`} gap={3}>
                <Text style={{ width: 22, fontFamily: font.displayHeavy, fontSize: 18, color: l.rank === 1 ? c.gold : c.muted }}>{l.rank}</Text>
                <Avatar name={l.name} size={28} highlight={l.me} />
                <Strong style={{ flex: 1, color: l.me ? c.gold : c.text }} numberOfLines={1}>{l.name}{l.me ? ' (you)' : ''}</Strong>
                <P faint style={{ fontSize: 12 }}>{l.days}d</P>
                <Strong style={{ width: 48, textAlign: 'right' }}>{l.total}</Strong>
              </Row>
            ))}
            {w.me && !w.leaders.some((l) => l.me) ? <P muted style={{ fontSize: 13 }}>You: #{w.me.rank} · {w.me.total} pts</P> : null}
          </>
        )}
        <P faint style={{ fontSize: 12 }}>Your best 5 days of the week count, so missing a day or two doesn’t sink you. Top of the week earns Trivia Champ.</P>
      </Card>
    </View>
  );
}

function untilMidnightUK(): string {
  const now = new Date();
  const uk = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/London' }));
  const mins = 24 * 60 - (uk.getHours() * 60 + uk.getMinutes());
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}
