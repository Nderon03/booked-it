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

// ── Badges ──────────────────────────────────────────────────────────────────────────────────
export interface Badge {
  key: string;
  name: string;
  how: string;
  icon: string; // Ionicons name
  earned: boolean;
  /** e.g. "3 / 10" while still working towards it */
  progress?: string;
}

export function badgesFor(userId: string, globalRows: ScoreRow[]): Badge[] {
  const s = statsFor(userId, globalRows);
  const mine = globalRows.filter((r) => r.user_id === userId && r.group_id === null);
  const upset = mine.some((r) => r.breakdown.some((b) => b.correct && b.share <= 0.1));
  const fiveStar = mine.some((r) => {
    const live = r.breakdown.filter((b) => !b.void);
    return live.length >= 5 && live.every((b) => b.correct);
  });
  return [
    { key: 'debut', name: 'Debut', how: 'Play your first card', icon: 'mic-outline', earned: s.shows >= 1 },
    { key: 'called-it', name: 'Called It', how: 'Get a pick right that 25% or fewer made', icon: 'flame-outline', earned: s.boldCalls >= 1 },
    { key: 'cash-in', name: 'Cash-In', how: 'Land a Lock', icon: 'briefcase-outline', earned: s.locksLanded >= 1 },
    { key: 'upset', name: 'Upset Special', how: 'Get a pick right that 10% or fewer made', icon: 'flash-outline', earned: upset },
    { key: 'show-stealer', name: 'Show Stealer', how: 'Top the global table for a show', icon: 'star-outline', earned: s.showWins >= 1 },
    { key: 'five-star', name: 'Five-Star Card', how: 'Get every pick right on a card (5+ picks)', icon: 'sparkles-outline', earned: fiveStar },
    { key: 'iron-man', name: 'Iron Man', how: 'Play 10 cards', icon: 'barbell-outline', earned: s.shows >= 10, progress: s.shows < 10 ? `${s.shows} / 10` : undefined },
  ];
}
