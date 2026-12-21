/** Booker mode in the app: long-range cards made by the autopilot for each PLE coming up. */
import { standings, type Standing } from './leaderboard';
import type { ScoreRow, Show } from './types';

export const isBooker = (s: Pick<Show, 'kind'> & { auto_key?: string | null }) => s.kind === 'futures' && !!s.auto_key && s.auto_key.startsWith('booker-');

/** The Booker table: points from Booker cards only (spoiler-safe, like every other table). */
export function bookerTable(scores: ScoreRow[], shows: Show[], hidden: Set<string>): Standing[] {
  return standings({ scores, shows: shows.filter(isBooker), hiddenShowIds: hidden });
}

/** How much the early-call bonus is worth right now, as a multiplier (×1.0 to ×1.5). */
export function earlyBonusNow(show: Pick<Show, 'opens_at' | 'locks_at'>, now: number): number {
  if (!show.opens_at) return 1;
  const open = Date.parse(show.opens_at);
  const lock = Date.parse(show.locks_at);
  if (!(lock > open)) return 1;
  const left = Math.max(0, Math.min(1, (lock - now) / (lock - open)));
  return Math.round((1 + 0.5 * left) * 100) / 100;
}
