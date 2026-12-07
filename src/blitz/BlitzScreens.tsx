/**
 * BLITZ screens: the hub (start one, your games) and a game (lobby → 60 seconds → result).
 * Head to head: play your turn and send the link, or both play at once; the result fills in
 * live. Same file in all three apps: keep them in step (BLITZ_APP holds what differs).
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, H1, Label, Loading, P, Row, Screen, Strong } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { savePendingInvite } from '@/lib/pendingInvite';
import { c, font, radius, space } from '@/theme/tokens';
import { BLITZ_APP } from './app';
import { blitzError, blitzGuess, shareChallenge, useBlitz, useBlitzCreate, useBlitzFinish, useBlitzMine, useBlitzStart, type BlitzPlayer, type BlitzReview, type BlitzTick, type BlitzView, type GuessResult } from './api';
import { clockSkew, outcome, outcomeLine, secondsLeft } from './logic';

const ACCENT = () => c.primary;

/** The hub: start a Blitz, and the ones you're in. */
export function BlitzHome() {
  const { session } = useAuth();
  const mine = useBlitzMine();
  const create = useBlitzCreate();
  const [error, setError] = useState<string | null>(null);
  if (!session) return <SignInFirst />;
  async function start() {
    setError(null);
    try {
      const g = await create.mutateAsync(undefined);
      router.push(`/blitz/${g.code}`);
    } catch (e) { setError(blitzError(e)); }
  }
  const games = mine.data ?? [];
  return (
    <Screen>
      <Card>
        <Row gap={2}><Ionicons name="flash" size={18} color={ACCENT()} /><Label color={ACCENT()}>BLITZ · HEAD TO HEAD</Label></Row>
        <H1>60 seconds. You vs a friend.</H1>
        <P muted>{BLITZ_APP.blurb}</P>
        <Button title="Start a Blitz" icon="flash" onPress={start} loading={create.isPending} />
        {error ? <P style={{ color: c.bad, fontSize: 13 }}>{error}</P> : null}
      </Card>
      {games.length ? (
        <View style={{ gap: space(2) }}>
          <Label>YOUR BLITZES</Label>
          {games.map((g) => {
            const yourGo = g.my_state !== 'done';
            const decided = g.my_score != null && g.them?.score != null;
            const line = yourGo ? (g.them?.state === 'done' ? `${g.them.name} has played. Your go.` : 'Your go.')
              : !g.them ? 'Waiting for a friend. Send the link.'
              : decided ? (g.my_score! > g.them.score! ? `You won ${g.my_score}–${g.them.score} vs ${g.them.name}` : g.my_score! < g.them.score! ? `${g.them.name} won ${g.them.score}–${g.my_score}` : `Draw ${g.my_score}–${g.them.score} with ${g.them.name}`)
              : `You got ${g.my_score}. Waiting for ${g.them.name}.`;
            const tone = yourGo ? ACCENT() : decided ? (g.my_score! > g.them!.score! ? c.good : g.my_score! < g.them!.score! ? c.bad : c.muted) : c.faint;
            return (
              <Pressable key={g.code} onPress={() => router.push(`/blitz/${g.code}`)} accessibilityRole="button" accessibilityLabel={line}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: yourGo ? ACCENT() : c.border, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
                <Text style={{ flex: 1, fontFamily: font.bodyMedium, fontSize: 14, color: c.text }} numberOfLines={2}>{line}</Text>
                <Ionicons name="chevron-forward" size={16} color={c.faint} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Screen>
  );
}

function SignInFirst({ code }: { code?: string }) {
  return (
    <Screen>
      <Card>
        <Label color={ACCENT()}>BLITZ</Label>
        <H1>{code ? 'You’ve been challenged' : 'Blitz a friend'}</H1>
        <P muted>Sign in to play. 60 seconds, typed answers, a point for each right one.</P>
        <Button title="Sign in to play" onPress={() => { if (code) savePendingInvite(`blitz/${code}`); router.push('/sign-in'); }} />
      </Card>
    </Screen>
  );
}

/** One game: lobby, your 60 seconds, then the result. */
export function BlitzGame({ code }: { code: string }) {
  const { session } = useAuth();
  const v = useBlitz(session ? code : undefined);
  if (!session) return <SignInFirst code={code} />;
  if (v.isLoading) return <Loading />;
  if (v.error || !v.data) {
    return (
      <Screen>
        <Card><P>{blitzError(v.error)}</P><Button title="Back to Blitz" variant="secondary" onPress={() => router.replace('/blitz')} /></Card>
      </Screen>
    );
  }
  const me = v.data.players.find((p) => p.me);
  if (!me || me.state === 'waiting') return <Lobby v={v.data} />;
  if (me.state === 'playing' && !v.data.finished) return <Play v={v.data} />;
  return <Result v={v.data} />;
}

function ShareButton({ v, score, primary }: { v: BlitzView; score: number | null; primary?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button title={copied ? 'Link copied. Paste it to a friend' : 'Send to a friend'} icon="paper-plane" variant={primary ? 'primary' : 'secondary'}
      onPress={async () => { if ((await shareChallenge(v.code, score)) === 'copied') setCopied(true); }} />
  );
}

function Lobby({ v }: { v: BlitzView }) {
  const start = useBlitzStart(v.code);
  const them = v.players.find((p) => !p.me);
  const full = !v.players.some((p) => p.me) && !v.can_join;
  const line = them?.state === 'done' ? `${them.name} scored ${them.score}. Beat it.`
    : them?.state === 'playing' ? `${them.name} is playing now. Jump in.`
    : them ? `${them.name} is in. Play whenever you like.`
    : `Play first, then send it, or send it first. Either way you get the ${BLITZ_APP.same}.`;
  return (
    <Screen>
      <Card>
        <Row gap={2}><Ionicons name="flash" size={18} color={ACCENT()} /><Label color={ACCENT()}>BLITZ</Label></Row>
        <H1>{v.mode === 'quickfire' ? '60 seconds. Answer as many as you can.' : '60 seconds. Name as many as you can.'}</H1>
        <P muted>{v.mode === 'quickfire' ? 'Type each answer. One point for each right one, skip any you don’t know.' : 'Type your answers. One point for each right one; common or rare, they all count the same.'}</P>
        {them?.state === 'done' ? (
          <View style={{ padding: space(3), borderRadius: radius.md, backgroundColor: c.primarySoft }}>
            <Strong style={{ color: c.text }}>{line}</Strong>
          </View>
        ) : <P style={{ fontSize: 14 }}>{line}</P>}
        {full ? <P style={{ color: c.bad }}>This Blitz already has two players. Start your own.</P> : (
          <Button title="Start: the clock runs for 60 seconds" icon="flash" onPress={() => start.mutate()} loading={start.isPending} />
        )}
        {start.error ? <P style={{ color: c.bad, fontSize: 13 }}>{blitzError(start.error)}</P> : null}
        {!them && !full ? <ShareButton v={v} score={null} /> : null}
      </Card>
    </Screen>
  );
}

type Flash = { tone: 'good' | 'bad' | 'muted'; text: string; at: number };

function Play({ v }: { v: BlitzView }) {
  const finish = useBlitzFinish(v.code);
  const [skew] = useState(() => clockSkew(v.server_now, Date.now()));
  const [now, setNow] = useState(Date.now());
  const [text, setText] = useState('');
  const [flash, setFlash] = useState<Flash | null>(null);
  const [right, setRight] = useState<string[]>(() => (v.players.find((p) => p.me)?.guesses ?? []).filter((g) => g.correct).map((g) => g.name));
  const [prompt, setPrompt] = useState(v.prompt);
  const [qNumber, setQNumber] = useState(v.q_number ?? 1);
  const [busy, setBusy] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const ended = useRef(false);
  const left = secondsLeft(v, now, skew);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left <= 0 && !ended.current) { ended.current = true; finish.mutate(); }
  }, [left, finish]);

  async function send(skip = false) {
    const answer = skip ? '' : text.trim();
    if ((!answer && v.mode !== 'quickfire') || busy || left <= 0) return;
    setText('');
    setBusy(v.mode === 'quickfire');
    try {
      const r: GuessResult = await blitzGuess(v.code, answer);
      if (r.correct) { setRight((x) => [...x, r.name ?? answer]); setFlash({ tone: 'good', text: `${r.name ?? answer} +1`, at: Date.now() }); }
      else if (r.repeat) setFlash({ tone: 'muted', text: `Already got ${r.name}`, at: Date.now() });
      else if (v.mode === 'quickfire') setFlash({ tone: skip ? 'muted' : 'bad', text: r.answer ? `${skip ? 'Skipped' : 'No'}: it was ${r.answer}` : 'No', at: Date.now() });
      else setFlash({ tone: 'bad', text: `${r.name ?? answer}: not an answer`, at: Date.now() });
      if (v.mode === 'quickfire') {
        if (r.next) { setPrompt(r.next); setQNumber(r.q_number ?? qNumber + 1); }
        else if (!ended.current) { ended.current = true; finish.mutate(); }
      }
    } catch (e) {
      setFlash({ tone: 'bad', text: blitzError(e), at: Date.now() });
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  const low = left <= 10;
  return (
    <Screen>
      <View style={{ gap: space(3) }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Label>TIME</Label>
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.displayHeavy, fontSize: 44, lineHeight: 46, color: low ? c.bad : c.text }}>{left}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Label>SCORE</Label>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 44, lineHeight: 46, color: ACCENT() }}>{right.length}</Text>
          </View>
        </Row>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
          <View style={{ width: `${(left / v.seconds) * 100}%`, height: 6, backgroundColor: low ? c.bad : ACCENT() }} />
        </View>
        <Card>
          {v.mode === 'quickfire' ? <Label>QUESTION {qNumber}</Label> : null}
          <Text style={{ fontFamily: font.bodySemi, fontSize: 19, lineHeight: 25, color: c.text }}>{prompt}</Text>
          <TextInput
            ref={input} value={text} onChangeText={setText} onSubmitEditing={() => send()} autoFocus blurOnSubmit={false}
            autoCorrect={false} autoCapitalize="words" returnKeyType="send" editable={left > 0} placeholder={BLITZ_APP.placeholder}
            placeholderTextColor={c.faint} accessibilityLabel="Your answer"
            style={{ fontFamily: font.bodyMedium, fontSize: 17, color: c.text, backgroundColor: c.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong, paddingHorizontal: space(3), paddingVertical: space(3), ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) }}
          />
          <Row gap={2}>
            <View style={{ flex: 1 }}><Button title="Enter" icon="return-down-back" onPress={() => send()} disabled={!text.trim() || left <= 0} small /></View>
            {v.mode === 'quickfire' ? <View style={{ flex: 1 }}><Button title="Skip" variant="secondary" onPress={() => send(true)} disabled={left <= 0 || busy} small /></View> : null}
          </Row>
          <Text accessibilityLiveRegion="polite" style={{ minHeight: 20, fontFamily: font.bodySemi, fontSize: 14, color: flash ? (flash.tone === 'good' ? c.good : flash.tone === 'bad' ? c.bad : c.muted) : 'transparent' }}>{flash?.text ?? ' '}</Text>
        </Card>
        {v.mode !== 'quickfire' && right.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[...right].reverse().map((n) => (
              <View key={n} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.good }}>
                <Text style={{ fontFamily: font.bodyMedium, fontSize: 13, color: c.text }}>{n}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <Button title="I’m done" variant="ghost" onPress={() => { if (!ended.current) { ended.current = true; finish.mutate(); } }} />
      </View>
    </Screen>
  );
}

function Column({ p, tone }: { p: BlitzPlayer | null; tone: string }) {
  return (
    <View style={{ flex: 1, gap: space(2), padding: space(3), borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 2, borderColor: tone }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.muted }} numberOfLines={1}>{p ? (p.me ? 'You' : p.name) : 'Your friend'}</Text>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 36, lineHeight: 38, color: c.text }}>{p?.state === 'done' ? p.score : '–'}</Text>
      {p?.guesses?.length ? (
        <View style={{ gap: 3 }}>
          {p.guesses.map((g, i) => (
            <Text key={i} style={{ fontFamily: font.body, fontSize: 12.5, lineHeight: 17, color: g.correct ? c.text : c.faint, textDecorationLine: g.correct ? 'none' : 'line-through' }}>
              {g.correct ? '✓ ' : ''}{g.prompt ? `${g.name || 'skipped'}` : g.name}
            </Text>
          ))}
        </View>
      ) : p && p.state !== 'done' ? (
        <Row gap={2}><ActivityIndicator size="small" color={c.faint} /><P faint style={{ fontSize: 12.5 }}>{p.state === 'playing' ? 'Playing…' : 'Not played yet'}</P></Row>
      ) : !p ? <P faint style={{ fontSize: 12.5 }}>Send the link</P> : null}
    </View>
  );
}

/** quickfire: what each question was, the answer, and how you both did */
function Review({ rows, them }: { rows: BlitzReview[]; them: BlitzPlayer | null }) {
  const mark = (t: BlitzTick | null, who: string) => (
    <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: !t ? c.faint : t.correct ? c.good : c.bad }} numberOfLines={1}>
      {who} {!t ? '–' : t.correct ? '✓' : t.raw ? `✗ ${t.raw}` : '✗ skipped'}
    </Text>
  );
  return (
    <View style={{ gap: space(2) }}>
      <Label>THE QUESTIONS</Label>
      {rows.map((r) => (
        <View key={r.n} style={{ gap: 2, paddingLeft: space(2.5), borderLeftWidth: 3, borderLeftColor: !r.me ? c.border : r.me.correct ? c.good : c.bad }}>
          <P muted style={{ fontSize: 12.5, lineHeight: 17 }}>{r.n}. {r.prompt}</P>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: c.text }}>{r.answer}</Text>
          <Row gap={3}>{mark(r.me, 'You')}{them?.state === 'done' ? mark(r.them, them.name) : null}</Row>
        </View>
      ))}
    </View>
  );
}

function Result({ v }: { v: BlitzView }) {
  const create = useBlitzCreate();
  const me = v.players.find((p) => p.me) ?? null;
  const them = v.players.find((p) => !p.me) ?? null;
  const o = outcome(v.players);
  const head = o.state === 'win' ? 'YOU WIN' : o.state === 'lose' ? 'YOU LOSE' : o.state === 'draw' ? 'DRAW' : 'YOUR SCORE IS IN';
  const headTone = o.state === 'win' ? c.good : o.state === 'lose' ? c.bad : c.text;
  const tone = (p: BlitzPlayer | null) => (o.state === 'waiting' || !p ? c.border : o.state === 'draw' ? c.muted : (o.state === 'win') === p.me ? c.good : c.bad);
  async function rematch() {
    const g = await create.mutateAsync(v.id).catch(() => null);
    if (g) router.replace(`/blitz/${g.code}`);
  }
  return (
    <Screen>
      <View style={{ gap: space(3) }}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <Label color={ACCENT()}>BLITZ</Label>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 34, color: headTone }}>{head}</Text>
          <P muted style={{ textAlign: 'center' }}>{outcomeLine(o)}</P>
        </View>
        {v.prompt ? <Card><Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: c.text }}>{v.prompt}</Text></Card> : null}
        <Row gap={2} style={{ alignItems: 'stretch' }}>
          <Column p={me} tone={tone(me)} />
          <Column p={them} tone={tone(them)} />
        </Row>
        {v.missed?.length ? (
          <View style={{ gap: 4 }}>
            <Label>{them?.state === 'done' ? 'NEITHER OF YOU GOT' : 'YOU MISSED'}</Label>
            <P muted style={{ fontSize: 13 }}>{v.missed.join(' · ')}</P>
          </View>
        ) : null}
        {v.review?.length ? <Review rows={v.review} them={them} /> : null}
        {!them ? <ShareButton v={v} score={me?.score ?? null} primary /> : null}
        {o.state !== 'waiting' ? <Button title={`Rematch: new ${BLITZ_APP.same.replace(/^same /, '')}`} icon="refresh" onPress={rematch} loading={create.isPending} /> : null}
        <Button title="All your Blitzes" variant="ghost" onPress={() => router.replace('/blitz')} />
      </View>
    </Screen>
  );
}
