/** The best moments for a season recap, from global score rows. Pure; see __tests__/recap.test.ts. */
import type { ScoreRow } from './types';

export interface RecapNumbers {
  points: number; shows: number; accuracy: number; boldCalls: number;
  bestShow: { id: string; points: number } | null;
  /** the right pick the fewest people made (share of the field) */
  boldest: { show: string; share: number } | null;
  locksLanded: number;
}

export function recapNumbers(all: Pick<ScoreRow, 'show_id' | 'group_id' | 'points' | 'bold_correct' | 'breakdown'>[], inSeason: Set<string>): RecapNumbers {
  const rows = all.filter((r) => r.group_id === null && inSeason.has(r.show_id));
  const byShow = new Map<string, number>();
  for (const r of rows) byShow.set(r.show_id, (byShow.get(r.show_id) ?? 0) + r.points);
  let bestShow: RecapNumbers['bestShow'] = null;
  for (const [id, points] of byShow) if (points > 0 && (!bestShow || points > bestShow.points)) bestShow = { id, points };
  const picks = rows.flatMap((r) => r.breakdown.filter((b) => !b.void).map((b) => ({ ...b, show: r.show_id })));
  let boldest: RecapNumbers['boldest'] = null;
  for (const b of picks) if (b.correct && (!boldest || b.share < boldest.share)) boldest = { show: b.show, share: b.share };
  return {
    points: rows.reduce((n, r) => n + r.points, 0),
    shows: byShow.size,
    accuracy: picks.length ? picks.filter((b) => b.correct).length / picks.length : 0,
    boldCalls: rows.reduce((n, r) => n + r.bold_correct, 0),
    bestShow, boldest,
    locksLanded: picks.filter((b) => b.isLock && b.correct).length,
  };
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
