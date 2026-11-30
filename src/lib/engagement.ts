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

// ── Weekly head-to-head ─────────────────────────────────────────────────────────────────────
/** Show week (Monday–Sunday, US Eastern so a Sunday-night PLE stays in its weekend). */
export function showWeek(iso: string): number {
  return weekIndex(new Date(Date.parse(iso) - 5 * 3600_000).toISOString());
}

/**
 * Who plays whom in a given week: a round-robin over the group (sorted ids, so everyone sees the
 * same pairs), rotating each week so you meet everyone in turn. Odd groups: one person sits out.
 */
export function pairings(memberIds: string[], week: number): [string, string | null][] {
  const ids = [...new Set(memberIds)].sort();
  if (ids.length < 2) return ids.map((id) => [id, null]);
  const list: (string | null)[] = ids.length % 2 ? [...ids, null] : [...ids];
  const n = list.length;
  const round = ((week % (n - 1)) + (n - 1)) % (n - 1);
  const rot = [list[0], ...list.slice(1).map((_, i) => list[1 + ((i + round) % (n - 1))])];
  const out: [string, string | null][] = [];
  for (let i = 0; i < n / 2; i++) {
    const a = rot[i];
    const b = rot[n - 1 - i];
    if (a === null) out.push([b as string, null]);
    else out.push([a, b]);
  }
  return out;
}

export function opponentFor(me: string, memberIds: string[], week: number): string | null {
  for (const [a, b] of pairings(memberIds, week)) {
    if (a === me) return b;
    if (b === me) return a;
  }
  return null;
}

export interface HeadToHead {
  week: number;
  opponent: string | null;
  me: number;
  them: number;
  /** finished weeks you won / lost / drew (weeks where at least one of you played) */
  record: { wins: number; losses: number; draws: number };
}

/** This week's matchup (points from this group's confirmed scores) and your record in past weeks. */
export function headToHead(me: string, memberIds: string[], groupRows: ScoreRow[], shows: Pick<Show, 'id' | 'starts_at'>[], now: Date): HeadToHead {
  const weekOf = new Map(shows.map((s) => [s.id, showWeek(s.starts_at)]));
  const pts = (user: string, week: number) => groupRows.filter((r) => r.user_id === user && weekOf.get(r.show_id) === week).reduce((a, r) => a + r.points, 0);
  const played = (user: string, week: number) => groupRows.some((r) => r.user_id === user && weekOf.get(r.show_id) === week);
  const thisWeek = showWeek(now.toISOString());
  const record = { wins: 0, losses: 0, draws: 0 };
  const weeks = [...new Set(groupRows.filter((r) => r.user_id === me).map((r) => weekOf.get(r.show_id)).filter((w): w is number => w !== undefined && w < thisWeek))];
  for (const w of weeks) {
    const opp = opponentFor(me, memberIds, w);
    if (!opp || !(played(me, w) || played(opp, w))) continue;
    const [a, b] = [pts(me, w), pts(opp, w)];
    if (a > b) record.wins++;
    else if (a < b) record.losses++;
    else record.draws++;
  }
  const opponent = opponentFor(me, memberIds, thisWeek);
  return { week: thisWeek, opponent, me: pts(me, thisWeek), them: opponent ? pts(opponent, thisWeek) : 0, record };
}

// ── Blinder of the Week ─────────────────────────────────────────────────────────────────────
export interface Blinder { userId: string; showId: string; questionId: string; optionId: string; share: number; points: number }

/**
 * The rarest correct call on any card from the last 7 days (everyone, global league). Only
 * counts real long shots (25% or fewer) and never a show the viewer is hiding with Spoiler Shield.
 */
export function blinderOfTheWeek(globalRows: ScoreRow[], shows: Pick<Show, 'id' | 'starts_at' | 'status'>[], hidden: Set<string>, now: Date): Blinder | null {
  const recent = new Set(shows.filter((s) => s.status === 'settled' && !hidden.has(s.id) && now.getTime() - Date.parse(s.starts_at) <= 7 * 86400_000).map((s) => s.id));
  let best: Blinder | null = null;
  for (const r of globalRows) {
    if (r.group_id !== null || !recent.has(r.show_id)) continue;
    for (const b of r.breakdown) {
      if (!b.correct || b.void || b.share > 0.25) continue;
      if (!best || b.share < best.share || (b.share === best.share && b.points > best.points)) {
        best = { userId: r.user_id, showId: r.show_id, questionId: b.questionId, optionId: b.optionId, share: b.share, points: b.points };
      }
    }
  }
  return best;
}
