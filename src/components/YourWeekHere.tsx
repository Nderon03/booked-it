/** Booked It's "Your week": last week's shows, your best and worst call (see YourWeek.tsx). */
import React, { useMemo } from 'react';
import { useLeagueScores, useQuestions, useReveals, useShows } from '@/lib/data';
import { hiddenShows } from '@/lib/leaderboard';
import { useAuth } from '@/providers/AuthProvider';
import { lastWeek, useShowYourWeek, YourWeek } from './YourWeek';

const pct = (share: number) => `${Math.max(1, Math.round(share * 100))}%`;

export function YourWeekHere() {
  const { userId, profile } = useAuth();
  const [show, close] = useShowYourWeek();
  const shows = useShows();
  const reveals = useReveals();
  const global = useLeagueScores(show ? 'global' : undefined);
  const week = useMemo(() => {
    if (!show || !userId || !shows.data || !global.data || !reveals.data) return null;
    const { from, to } = lastWeek();
    const hidden = hiddenShows(shows.data, reveals.data, profile?.spoiler_free !== false);
    const inWeek = new Set(shows.data.filter((s) => s.status === 'settled' && !hidden.has(s.id) && Date.parse(s.starts_at) >= from && Date.parse(s.starts_at) < to).map((s) => s.id));
    const mine = global.data.filter((r) => r.user_id === userId && inWeek.has(r.show_id));
    const calls = mine.flatMap((r) => r.breakdown.filter((b) => !b.void).map((b) => ({ ...b, show: r.show_id })));
    if (!calls.length) return null;
    const best = calls.filter((b) => b.correct).sort((a, b) => a.share - b.share || b.points - a.points)[0];
    const worst = calls.filter((b) => !b.correct && b.share >= 0.5).sort((a, b) => b.share - a.share)[0];
    return { points: mine.reduce((n, r) => n + r.points, 0), calls: calls.length, best, worst };
  }, [show, userId, shows.data, global.data, reveals.data, profile?.spoiler_free]);
  const bq = useQuestions(week?.best?.show);
  const wq = useQuestions(week?.worst?.show);
  if (!week) return null;
  const label = (qs: typeof bq.data, qid?: string, oid?: string) => {
    const q = qs?.find((x) => x.id === qid);
    return { prompt: q?.prompt ?? '', option: q?.options.find((o) => o.id === oid)?.label ?? '' };
  };
  const b = week.best && label(bq.data, week.best.questionId, week.best.optionId);
  const w = week.worst && label(wq.data, week.worst.questionId, week.worst.optionId);
  return (
    <YourWeek
      onClose={close}
      summary={{
        points: week.points,
        calls: week.calls,
        best: week.best && b?.option ? { title: b.option, detail: `${b.prompt} Only ${pct(week.best.share)} saw it coming.` } : null,
        worst: week.worst && w?.option ? { title: w.option, detail: `${w.prompt} ${pct(week.worst.share)} of players got this one.` } : null,
      }}
    />
  );
}
