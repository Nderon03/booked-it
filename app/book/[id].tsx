/**
 * Book It Yourself: draft the card you think WWE will run at a premium live event. Matches you
 * booked before WWE announced them score when they make the real card.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, Disclaimer, Display, Empty, Input, Label, Loading, P, Pill, Row, Screen, SectionHeader, Strong } from '@/components/ui';
import {
  MATCH_POINTS, MAX_BOOKED, WINNER_POINTS, bookingProblem, parseSide, sideText, suggest,
  useBookableEvents, useBookerTable, useBookingPoints, useMyBooking, useRoster, useSaveBooking,
  type BookedMatch, type BookingPoint,
} from '@/lib/booking';
import { countdown, when } from '@/lib/format';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

interface Draft { a: string; b: string; winner: 'a' | 'b' | null }

const toDraft = (m: BookedMatch): Draft => ({ a: sideText(m.a), b: sideText(m.b), winner: m.winner });
const fromDraft = (d: Draft): BookedMatch => ({ a: parseSide(d.a), b: parseSide(d.b), winner: d.winner });

export default function BookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const events = useBookableEvents();
  const booking = useMyBooking(id);
  const points = useBookingPoints(id);
  const roster = useRoster();
  const save = useSaveBooking(id ?? '');
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [focus, setFocus] = useState<{ i: number; side: 'a' | 'b' } | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const ev = events.data?.find((e) => e.id === id);
  const locked = !!ev && Date.parse(ev.locks_at) <= now;
  const table = useBookerTable(id, locked);
  const saved = booking.data?.card ?? [];
  useEffect(() => {
    if (drafts === null && booking.isFetched) setDrafts(saved.length ? saved.map(toDraft) : [{ a: '', b: '', winner: null }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking.isFetched]);

  const mine = useMemo(() => new Map((points.data ?? []).filter((p) => p.user_id === userId).map((p) => [p.idx, p])), [points.data, userId]);
  const card = (drafts ?? []).map(fromDraft).filter((m) => m.a.length || m.b.length);
  const problem = bookingProblem(card);
  const dirty = JSON.stringify(card.map(({ a, b, winner }) => ({ a, b, winner }))) !== JSON.stringify(saved.map(({ a, b, winner }) => ({ a, b, winner })));

  if (events.isLoading || booking.isLoading) return <Loading />;
  if (!ev) return <Screen><Empty icon="calendar-outline" title="Nothing to book" body="Booking opens for each premium live event up to 60 days before it, and closes at the bell." /></Screen>;

  const set = (i: number, patch: Partial<Draft>) => setDrafts((d) => (d ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const myTotal = [...mine.values()].reduce((s, p) => s + p.points, 0);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Book It Yourself' }} />
      <View style={{ gap: space(2) }}>
        <Label color={c.gold}>BOOK IT YOURSELF · {when(ev.starts_at).toUpperCase()}</Label>
        <Display>{ev.title}</Display>
        <Row style={{ flexWrap: 'wrap' }}>
          {!locked ? <Pill label={`Closes in ${countdown(ev.locks_at, now)}`} icon="alarm-outline" color={c.primary} /> : <Pill label="Booking closed" icon="lock-closed" color={c.muted} />}
          <Pill label={`${ev.announced} match${ev.announced === 1 ? '' : 'es'} announced`} icon="megaphone-outline" color={c.faint} />
          {mine.size ? <Pill label={`${myTotal} pts so far`} icon="star" color={c.gold} solid={myTotal > 0} /> : null}
        </Row>
        <P muted style={{ fontSize: 13.5 }}>
          You’re the booker. Draft the card you think WWE will run, before they announce it. Each match that makes the real card scores +{MATCH_POINTS}, and +{WINNER_POINTS} more if you had the right winner. A match only counts if you booked it before WWE announced it, so book early. Separate from your season points.
        </P>
      </View>

      {(drafts ?? []).map((d, i) => {
        const result = !dirty ? mine.get(i) : undefined;
        const lockedRow = locked;
        return (
          <Card key={i} style={{ gap: space(2) }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Strong>Match {i + 1}</Strong>
              {!lockedRow ? (
                <Pressable onPress={() => setDrafts((x) => (x ?? []).filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Remove match ${i + 1}`} hitSlop={8}>
                  <Ionicons name="close-circle-outline" size={20} color={c.faint} />
                </Pressable>
              ) : null}
            </Row>
            {lockedRow ? (
              <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: c.text }}>{d.a} <Text style={{ color: c.faint }}>vs</Text> {d.b}</Text>
            ) : (
              <>
                {(['a', 'b'] as const).map((side) => (
                  <View key={side} style={{ gap: space(1) }}>
                    <Input value={d[side]} onChangeText={(t) => set(i, { [side]: t })} placeholder={side === 'a' ? 'e.g. Cody Rhodes' : 'vs, e.g. Jey Uso & Jimmy Uso'}
                      onFocus={() => setFocus({ i, side })} accessibilityLabel={`Match ${i + 1}, ${side === 'a' ? 'first' : 'second'} side`} autoCapitalize="words" maxLength={160} />
                    {focus?.i === i && focus.side === side ? (
                      <Row style={{ flexWrap: 'wrap' }} gap={1.5}>
                        {suggest(roster.data ?? [], d[side], [...parseSide(d.a), ...parseSide(d.b)]).map((n) => (
                          <Chip key={n} label={n} onPress={() => {
                            const parts = d[side].split(/(&|\+|,)/);
                            parts[parts.length - 1] = (parts.length > 1 ? ' ' : '') + n;
                            set(i, { [side]: parts.join('').replace(/\s+/g, ' ').trim() });
                          }} />
                        ))}
                      </Row>
                    ) : null}
                  </View>
                ))}
                <P faint style={{ fontSize: 12 }}>Tag teams: put “&” between names.</P>
              </>
            )}
            <Row style={{ flexWrap: 'wrap' }} gap={1.5}>
              <Label>Winner</Label>
              {(['a', 'b'] as const).map((w) => (
                <Chip key={w} label={parseSide(d[w]).join(' & ') || (w === 'a' ? 'First side' : 'Second side')} active={d.winner === w} color={c.gold} onPress={lockedRow ? undefined : () => set(i, { winner: d.winner === w ? null : w })} />
              ))}
            </Row>
            <Status p={result} saved={!dirty && i < saved.length} />
          </Card>
        );
      })}

      {!locked ? (
        <View style={{ gap: space(2) }}>
          {(drafts?.length ?? 0) < MAX_BOOKED ? <Button variant="secondary" icon="add" title="Book another match" onPress={() => setDrafts((d) => [...(d ?? []), { a: '', b: '', winner: null }])} /> : null}
          {problem ? <P style={{ color: c.bad, fontSize: 13 }}>{problem}</P> : null}
          {save.error ? <P style={{ color: c.bad, fontSize: 13 }}>{(save.error as Error).message}</P> : null}
          <Button icon="create-outline" title={dirty ? 'Save my booking' : 'Booking saved'} disabled={!dirty || !!problem} loading={save.isPending} onPress={() => save.mutate(card)} />
        </View>
      ) : null}

      {locked ? (
        <View style={{ gap: space(2) }}>
          <SectionHeader title="The bookers" />
          {(table.data ?? []).length === 0 ? <P muted>Nobody booked this one.</P> : null}
          {(table.data ?? []).map((r, i) => (
            <Row key={r.user_id} style={{ justifyContent: 'space-between', paddingVertical: space(1.5), borderBottomWidth: 1, borderBottomColor: c.border }}>
              <Row gap={2} style={{ flexShrink: 1 }}>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 15, color: i === 0 ? c.gold : c.muted, width: 22 }}>{i + 1}</Text>
                <Strong numberOfLines={1} style={{ flexShrink: 1, color: r.user_id === userId ? c.primary : c.text }}>{r.display_name}</Strong>
              </Row>
              <P muted style={{ fontSize: 12.5 }}>{r.on_card}/{r.booked} on the card · {r.winners} winners · <Text style={{ fontFamily: font.bodySemi, color: c.text }}>{r.points}</Text></P>
            </Row>
          ))}
          <Button small variant="ghost" title="Open the card" icon="arrow-forward" onPress={() => router.push(`/show/${ev.id}`)} />
        </View>
      ) : null}
      <Disclaimer />
    </Screen>
  );
}

function Status({ p, saved }: { p?: BookingPoint; saved: boolean }) {
  if (!saved) return <P faint style={{ fontSize: 12.5 }}>Not saved yet.</P>;
  if (!p || !p.on_card) return <Row gap={1.5}><Ionicons name="time-outline" size={14} color={c.faint} /><P faint style={{ fontSize: 12.5 }}>Not on the card (yet).</P></Row>;
  if (!p.early) return <Row gap={1.5}><Ionicons name="information-circle-outline" size={14} color={c.muted} /><P muted style={{ fontSize: 12.5 }}>On the card, but WWE announced it before you booked it. No points.</P></Row>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1.5), padding: space(2), borderRadius: radius.md, backgroundColor: c.goldSoft }}>
      <Ionicons name="checkmark-circle" size={16} color={c.gold} />
      <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.text, flexShrink: 1 }}>
        Called it before WWE did. +{MATCH_POINTS}{p.winner_right ? `, and the right winner +${WINNER_POINTS}` : ''}
      </Text>
    </View>
  );
}
