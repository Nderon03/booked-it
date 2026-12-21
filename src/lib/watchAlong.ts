/**
 * Watch-along: while a show is on, how each person in your group is doing on the results so far.
 * Uses the live results (what the results sites say, before the official scoring), so it's a
 * running tally, not points.
 */
export type Dot = 'right' | 'wrong' | 'waiting' | 'none';
export interface LiveAnswer { option_ids: string[]; confirmed: boolean }
export interface WatchRow { userId: string; right: number; wrong: number; dots: { dot: Dot; early: boolean }[] }

export function watchAlong(p: {
  /** card order */
  questions: { id: string; kind: string }[];
  picks: { user_id: string; question_id: string; option_id: string }[];
  members: string[];
  live: Map<string, LiveAnswer>;
}): WatchRow[] {
  const winners = p.questions.filter((q) => q.kind === 'winner');
  const pickOf = new Map(p.picks.map((x) => [`${x.user_id}|${x.question_id}`, x.option_id]));
  const rows: WatchRow[] = [];
  for (const u of p.members) {
    if (!p.picks.some((x) => x.user_id === u)) continue;
    let right = 0;
    let wrong = 0;
    for (const q of p.questions) {
      const r = p.live.get(q.id);
      const mine = pickOf.get(`${u}|${q.id}`);
      if (!r || !mine) continue;
      if (r.option_ids.includes(mine)) right++;
      else wrong++;
    }
    const dots = winners.map((q) => {
      const r = p.live.get(q.id);
      const mine = pickOf.get(`${u}|${q.id}`);
      if (!mine) return { dot: 'none' as Dot, early: false };
      if (!r) return { dot: 'waiting' as Dot, early: false };
      return { dot: (r.option_ids.includes(mine) ? 'right' : 'wrong') as Dot, early: !r.confirmed };
    });
    rows.push({ userId: u, right, wrong, dots });
  }
  return rows.sort((a, b) => b.right - a.right || a.wrong - b.wrong || a.userId.localeCompare(b.userId));
}
