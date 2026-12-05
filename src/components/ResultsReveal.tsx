/**
 * When you open the app and a show you played has results you haven't seen: a "Results are in"
 * moment first. Reveal → your recap for the night → then straight on to the next show's card.
 * Each reveal is remembered (it also lifts Spoiler Shield for that show), so it's shown once.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLeagueScores, useQuestions, useReveal, useReveals, useShows } from '@/lib/data';
import { rankScores } from '@game/scoring.ts';
import { useAuth } from '@/providers/AuthProvider';
import { Button, P } from './ui';
import { Receipt } from './Receipt';
import { BeltMark } from './Logo';
import { afterEntrance } from './Entrance';
import { reveal as revealSound } from '@/lib/sound';
import { c, font, space } from '@/theme/tokens';
import type { Show } from '@/lib/types';

let closedThisVisit = false;

export function ResultsReveal() {
  const { userId } = useAuth();
  const shows = useShows();
  const reveals = useReveals();
  const global = useLeagueScores('global');
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(!closedThisVisit);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const reveal = useReveal();
  useEffect(() => afterEntrance(() => setReady(true)), []);

  // settled in the last 4 days, you played it, and you haven't opened its results yet
  const unopened = useMemo(() => {
    if (!userId || !reveals.data || !global.data) return [] as Show[];
    const mine = new Set(global.data.filter((r) => r.user_id === userId).map((r) => r.show_id));
    return (shows.data ?? [])
      .filter((s) => s.status === 'settled' && mine.has(s.id) && !reveals.data!.has(s.id) && !seen.has(s.id) && Date.now() - Date.parse(s.starts_at) < 4 * 86400_000)
      .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  }, [shows.data, reveals.data, global.data, userId, seen]);

  const current = revealed ? (shows.data ?? []).find((s) => s.id === revealed) : unopened[0];
  const nextShow = (shows.data ?? []).find((s) => s.status === 'published' && Date.parse(s.locks_at) > Date.now());
  const close = () => { closedThisVisit = true; setOpen(false); };
  if (!ready || !open || !current) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(5,6,9,0.96)' }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space(5), gap: space(5), maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          {revealed ? (
            <Recap show={current} userId={userId!} next={unopened[0] ?? null} upNext={nextShow ?? null}
              onNextResult={() => setRevealed(null)}
              onClose={close} />
          ) : (
            <View style={{ alignItems: 'center', gap: space(4) }}>
              <BeltMark size={84} />
              <View style={{ alignItems: 'center', gap: space(1) }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.6, color: c.gold }}>RESULTS ARE IN</Text>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 38, lineHeight: 40, color: '#fff', textAlign: 'center', transform: [{ skewX: '-6deg' }] }}>{current.title.toUpperCase()}</Text>
                <P muted style={{ textAlign: 'center' }}>{unopened.length > 1 ? `${unopened.length} shows have results waiting.` : 'Your picks have been scored.'} Ready to see how you did?</P>
              </View>
              <View style={{ width: '100%', gap: space(2) }}>
                <Button title="Reveal my result" icon="eye" onPress={() => { reveal.mutate(current.id); setSeen((x) => new Set(x).add(current.id)); setRevealed(current.id); revealSound(); }} />
                <Button title="Not yet, no spoilers" variant="ghost" onPress={close} />
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Recap({ show, userId, next, upNext, onNextResult, onClose }: { show: Show; userId: string; next: Show | null; upNext: Show | null; onNextResult: (id: string) => void; onClose: () => void }) {
  const global = useLeagueScores('global');
  const qs = useQuestions(show.id);
  const table = rankScores((global.data ?? []).filter((r) => r.show_id === show.id).map((r) => ({ ...r, boldCorrect: r.bold_correct, firstPickAt: r.first_pick_at })));
  const i = table.findIndex((r) => r.user_id === userId);
  const mine = table[i];
  if (!mine || !qs.data) return <P muted style={{ textAlign: 'center' }}>Loading your night…</P>;
  const live = mine.breakdown.filter((b) => !b.void);
  const best = [...live].filter((b) => b.correct).sort((a, b) => a.share - b.share || b.points - a.points)[0];
  const q = best && qs.data.find((x) => x.id === best.questionId);
  const o = q?.options.find((x) => x.id === best.optionId);
  return (
    <View style={{ gap: space(4) }}>
      <Receipt
        showTitle={show.title}
        total={mine.points}
        rank={i + 1}
        of={table.length}
        correct={live.filter((b) => b.correct).length}
        picks={live.length}
        perfect={live.length >= 3 && live.every((b) => b.correct)}
        best={q && o ? { prompt: q.prompt, answer: o.label, share: best!.share, points: best!.points } : null}
      />
      <View style={{ gap: space(2) }}>
        {next ? (
          <Button title={`Next result: ${next.title}`} icon="arrow-forward" onPress={() => onNextResult(next.id)} />
        ) : upNext ? (
          <Button title={`Up next: ${upNext.title}, make your picks`} icon="flash" onPress={() => { onClose(); router.push(`/show/${upNext.id}`); }} />
        ) : null}
        <Button title="See the full card" variant="secondary" icon="list" onPress={() => { onClose(); router.push(`/show/${show.id}`); }} />
        <Button title="Home" variant="ghost" onPress={onClose} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
        <Ionicons name="checkmark-done" size={14} color={c.faint} />
        <P faint style={{ fontSize: 12 }}>Spoiler Shield lifted for this show</P>
      </View>
    </View>
  );
}
