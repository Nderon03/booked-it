/**
 * XP, levels and badges — worked out only from confirmed scores (the global-league score rows),
 * so they can never show anything that didn't happen. Pure functions; see __tests__/progress.test.ts.
 */
import type { ScoreRow } from './types';

// ── XP ──────────────────────────────────────────────────────────────────────────────────────
export const XP_PER_SHOW = 20;
export const XP_PER_BOLD_CALL = 10;
export const XP_PER_CORRECT_LOCK = 15;

/** XP for one show: turning up, the points you scored (never negative), bold calls, a Lock that landed. */
export function showXp(row: Pick<ScoreRow, 'points' | 'bold_correct' | 'breakdown'>): number {
  const lockLanded = row.breakdown.some((b) => b.isLock && b.correct);
  return XP_PER_SHOW + Math.max(0, row.points) + XP_PER_BOLD_CALL * row.bold_correct + (lockLanded ? XP_PER_CORRECT_LOCK : 0);
}

// ── Levels: climb the ladder, grab the briefcase ───────────────────────────────────────────
export const LEVELS = [
  { title: 'Rookie', xp: 0 },
  { title: 'Opening Match', xp: 100 },
  { title: 'Tag Team Contender', xp: 250 },
  { title: 'Midcarder', xp: 450 },
  { title: 'Upper Midcard', xp: 700 },
  { title: 'Number One Contender', xp: 1000 },
  { title: 'Main Eventer', xp: 1400 },
  { title: 'World Champion', xp: 1900 },
  { title: 'Grand Slam Champion', xp: 2500 },
  { title: 'Hall of Famer', xp: 3200 },
] as const;

export const RUNGS = 6;

export interface LevelInfo {
  level: number; // 1-based
  title: string;
  xp: number;
  /** XP at the start of this level and at the next one (null at the top) */
  floor: number;
  next: number | null;
  nextTitle: string | null;
  /** 0–1 progress up this level's ladder */
  progress: number;
  /** rungs climbed on this level's ladder (0–RUNGS) */
  rungs: number;
  toNext: number;
}

export function levelFor(xp: number): LevelInfo {
  const x = Math.max(0, Math.floor(xp));
  let i = 0;
  while (i + 1 < LEVELS.length && x >= LEVELS[i + 1].xp) i++;
  const floor = LEVELS[i].xp;
  const next = i + 1 < LEVELS.length ? LEVELS[i + 1].xp : null;
  const progress = next === null ? 1 : (x - floor) / (next - floor);
  return {
    level: i + 1,
    title: LEVELS[i].title,
    xp: x,
    floor,
    next,
    nextTitle: next === null ? null : LEVELS[i + 1].title,
    progress,
    rungs: Math.min(RUNGS, Math.floor(progress * RUNGS)),
    toNext: next === null ? 0 : next - x,
  };
}

// ── Stats ───────────────────────────────────────────────────────────────────────────────────
export interface Stats {
  shows: number;
  points: number;
  xp: number;
  correct: number;
  picks: number;
  accuracy: number; // 0–1 over non-void picks
  boldCalls: number;
  locksLanded: number;
  locksPlayed: number;
  bestShow: { showId: string; points: number } | null;
  showWins: number; // shows where you topped the global table
}

export function statsFor(userId: string, globalRows: ScoreRow[]): Stats {
  const mine = globalRows.filter((r) => r.user_id === userId && r.group_id === null);
  const picks = mine.flatMap((r) => r.breakdown.filter((b) => !b.void));
  const locks = picks.filter((b) => b.isLock);
  const best = [...mine].sort((a, b) => b.points - a.points)[0];
  const byShow = new Map<string, ScoreRow[]>();
  for (const r of globalRows.filter((x) => x.group_id === null)) byShow.set(r.show_id, [...(byShow.get(r.show_id) ?? []), r]);
  const showWins = mine.filter((r) => {
    const rows = byShow.get(r.show_id) ?? [];
    return rows.length > 1 && r.points > 0 && rows.every((o) => o.user_id === userId || o.points < r.points);
  }).length;
  return {
    shows: mine.length,
    points: mine.reduce((a, r) => a + r.points, 0),
    xp: mine.reduce((a, r) => a + showXp(r), 0),
    correct: picks.filter((b) => b.correct).length,
    picks: picks.length,
    accuracy: picks.length ? picks.filter((b) => b.correct).length / picks.length : 0,
    boldCalls: mine.reduce((a, r) => a + r.bold_correct, 0),
    locksLanded: locks.filter((b) => b.correct).length,
    locksPlayed: locks.length,
    bestShow: best ? { showId: best.show_id, points: best.points } : null,
    showWins,
  };
}

// ── Badges (tiered: earn it again and it upgrades) ──────────────────────────────────────────
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Hall of Fame'] as const;
export type TierName = (typeof TIERS)[number];

export interface Badge {
  key: string;
  name: string;
  /** what counts, e.g. "Cards where every pick was right" */
  how: string;
  icon: string; // Ionicons name
  /** how many you've done */
  count: number;
  /** thresholds for Bronze → Hall of Fame */
  steps: [number, number, number, number];
  /** 0 = not yet, 1–4 = Bronze…Hall of Fame */
  tier: number;
  tierName: TierName | null;
  /** next threshold (null at Hall of Fame) */
  next: number | null;
  earned: boolean;
}

export interface DeepCutStats { days: number; best_streak: number; unique_answers: number; weekly_wins: number }

function tiered(key: string, name: string, how: string, icon: string, count: number, steps: [number, number, number, number]): Badge {
  const tier = steps.filter((t) => count >= t).length;
  return { key, name, how, icon, count, steps, tier, tierName: tier ? TIERS[tier - 1] : null, next: tier < 4 ? steps[tier] : null, earned: tier > 0 };
}

/** Longest run of Locks that landed, in show order (a wrong Lock resets it; a void one is skipped). */
export function lockStreaks(userId: string, rows: ScoreRow[], showStart?: Map<string, string>): { best: number; current: number } {
  const mine = rows.filter((r) => r.user_id === userId && r.group_id === null);
  const ordered = showStart ? [...mine].sort((a, b) => (showStart.get(a.show_id) ?? '').localeCompare(showStart.get(b.show_id) ?? '')) : mine;
  let best = 0;
  let run = 0;
  for (const r of ordered) {
    const lock = r.breakdown.find((b) => b.isLock && !b.void);
    if (!lock) continue;
    run = lock.correct ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { best, current: run };
}

/** Cards where every (non-void) pick was right — at least 3 picks. */
export function perfectCards(userId: string, rows: ScoreRow[]): number {
  return rows.filter((r) => {
    if (r.user_id !== userId || r.group_id !== null) return false;
    const live = r.breakdown.filter((b) => !b.void);
    return live.length >= 3 && live.every((b) => b.correct);
  }).length;
}

export function badgesFor(userId: string, globalRows: ScoreRow[], extra: { showStart?: Map<string, string>; weekStreakBest?: number; deepcut?: DeepCutStats | null; headToHeadWins?: number } = {}): Badge[] {
  const s = statsFor(userId, globalRows);
  const mine = globalRows.filter((r) => r.user_id === userId && r.group_id === null);
  const blinders = mine.reduce((n, r) => n + r.breakdown.filter((b) => b.correct && !b.void && b.share <= 0.1).length, 0);
  const dc = extra.deepcut;
  return [
    tiered('perfect', 'Perfect Card', 'Every pick right on a card', 'sparkles', perfectCards(userId, globalRows), [1, 3, 10, 25]),
    tiered('blinder', 'Blinder', 'Right when 10% or fewer saw it coming', 'flash', blinders, [1, 5, 20, 50]),
    tiered('lock-streak', 'Lock Streak', 'Locks landed in a row (best run)', 'lock-closed', lockStreaks(userId, globalRows, extra.showStart).best, [3, 5, 10, 20]),
    tiered('show-stealer', 'Show Stealer', 'Topped everyone on a card', 'star', s.showWins, [1, 5, 15, 40]),
    tiered('head-to-head', 'Head-to-Head', 'Weekly group head-to-heads won', 'people', extra.headToHeadWins ?? 0, [1, 10, 25, 50]),
    tiered('regular', 'Regular', 'Cards played', 'tv', s.shows, [5, 25, 75, 150]),
    tiered('week-streak', 'Every Week', 'Weeks in a row with a card played (best)', 'calendar', extra.weekStreakBest ?? 0, [4, 10, 26, 52]),
    tiered('deep-diver', 'Deep Diver', 'DEEP CUT days in a row (best)', 'diamond', dc?.best_streak ?? 0, [7, 30, 100, 365]),
    tiered('deepest-cut', 'Deepest Cut', 'DEEP CUT answers nobody else gave', 'eye', dc?.unique_answers ?? 0, [1, 10, 50, 150]),
    tiered('dc-champ', 'Trivia Champ', 'DEEP CUT weeks finished top', 'trophy', dc?.weekly_wins ?? 0, [1, 5, 15, 40]),
  ];
}

/** The numbers on the back of a card. */
export function backStats(s: Stats): { label: string; value: string }[] {
  return [
    { label: 'Shows', value: String(s.shows) },
    { label: 'Points', value: String(s.points) },
    { label: 'Accuracy', value: s.picks ? `${Math.round(s.accuracy * 100)}%` : '–' },
    { label: 'Best show', value: s.bestShow ? `${s.bestShow.points} pts` : '–' },
    { label: 'Bold calls', value: String(s.boldCalls) },
    { label: 'Show wins', value: String(s.showWins) },
  ];
}
