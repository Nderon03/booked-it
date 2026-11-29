/**
 * Streaks and rivalries — from confirmed scores only. Pure functions; see __tests__/engagement.test.ts.
 */
import type { ScoreRow, Show } from './types';

/** Monday-based week number (UTC) — a show week runs Monday to Sunday. */
export function weekIndex(iso: string): number {
  const t = Date.parse(iso);
  const days = Math.floor(t / 86400_000);
  // 1970-01-01 was a Thursday; shift so weeks start on Monday
  return Math.floor((days + 3) / 7);
}

export interface Streak {
  current: number; // weeks in a row (this week or last week counts as "still going")
  best: number;
  playedThisWeek: boolean;
}

/** Weeks in a row with at least one confirmed card played. */
export function weeklyStreak(userId: string, rows: ScoreRow[], shows: Pick<Show, 'id' | 'starts_at'>[], now: Date): Streak {
  const start = new Map(shows.map((s) => [s.id, s.starts_at]));
  const weeks = [...new Set(rows.filter((r) => r.user_id === userId && r.group_id === null && start.has(r.show_id)).map((r) => weekIndex(start.get(r.show_id)!)))].sort((a, b) => a - b);
  if (!weeks.length) return { current: 0, best: 0, playedThisWeek: false };
  let best = 1;
  let run = 1;
  for (let i = 1; i < weeks.length; i++) {
    run = weeks[i] === weeks[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const thisWeek = weekIndex(now.toISOString());
  const last = weeks[weeks.length - 1];
  const alive = last === thisWeek || last === thisWeek - 1;
  let current = 0;
  if (alive) {
    current = 1;
    for (let i = weeks.length - 1; i > 0 && weeks[i] === weeks[i - 1] + 1; i--) current++;
  }
  return { current, best, playedThisWeek: last === thisWeek };
}

export interface Rivalry {
  userId: string;
  wins: number; // shows where I outscored them
  losses: number;
  draws: number;
}

/** Head-to-head in a group: on every show you both played, who scored more. */
export function rivalries(me: string, groupRows: ScoreRow[]): Rivalry[] {
  const byShow = new Map<string, ScoreRow[]>();
  for (const r of groupRows) byShow.set(r.show_id, [...(byShow.get(r.show_id) ?? []), r]);
  const out = new Map<string, Rivalry>();
  for (const rows of byShow.values()) {
    const mine = rows.find((r) => r.user_id === me);
    if (!mine) continue;
    for (const o of rows) {
      if (o.user_id === me) continue;
      const rv = out.get(o.user_id) ?? { userId: o.user_id, wins: 0, losses: 0, draws: 0 };
      if (mine.points > o.points) rv.wins++;
      else if (mine.points < o.points) rv.losses++;
      else rv.draws++;
      out.set(o.user_id, rv);
    }
  }
  return [...out.values()].sort((a, b) => b.wins + b.losses + b.draws - (a.wins + a.losses + a.draws));
}

export function rivalryLine(r: Rivalry, name: string): string {
  if (r.wins > r.losses) return `You lead ${name} ${r.wins}–${r.losses}`;
  if (r.losses > r.wins) return `${name} leads you ${r.losses}–${r.wins}`;
  return `All square with ${name} ${r.wins}–${r.losses}`;
}
