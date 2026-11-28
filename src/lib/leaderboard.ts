/** Leaderboards from per-show score rows. Spoiler-safe: shows you haven't revealed are left out. */
import { rankScores } from '@game/scoring.ts';
import type { ScoreRow, Show } from './types';

export interface Standing {
  userId: string;
  points: number;
  correct: number;
  boldCorrect: number;
  firstPickAt: string;
  shows: number;
}

export interface LeaderboardInput {
  scores: ScoreRow[];
  shows: Pick<Show, 'id' | 'starts_at' | 'status'>[];
  /** settled shows this viewer hasn't revealed yet (spoiler-free mode) */
  hiddenShowIds: Set<string>;
  range?: { from: string; to: string } | null;
  onlyShowId?: string | null;
}

export function standings({ scores, shows, hiddenShowIds, range, onlyShowId }: LeaderboardInput): Standing[] {
  const ok = new Set(
    shows
      .filter((s) => s.status === 'settled' && !hiddenShowIds.has(s.id))
      .filter((s) => !onlyShowId || s.id === onlyShowId)
      .filter((s) => !range || (s.starts_at >= range.from && s.starts_at < range.to))
      .map((s) => s.id),
  );
  const by = new Map<string, Standing>();
  for (const r of scores) {
    if (!ok.has(r.show_id)) continue;
    const s = by.get(r.user_id) ?? { userId: r.user_id, points: 0, correct: 0, boldCorrect: 0, firstPickAt: r.first_pick_at, shows: 0 };
    s.points += r.points;
    s.correct += r.correct;
    s.boldCorrect += r.bold_correct;
    s.shows += 1;
    if (r.first_pick_at < s.firstPickAt) s.firstPickAt = r.first_pick_at;
    by.set(r.user_id, s);
  }
  return rankScores([...by.values()]);
}

/** Settled shows the viewer must reveal before they count (only in spoiler-free mode). */
export function hiddenShows(shows: Pick<Show, 'id' | 'status'>[], revealed: Set<string>, spoilerFree: boolean): Set<string> {
  if (!spoilerFree) return new Set();
  return new Set(shows.filter((s) => s.status === 'settled' && !revealed.has(s.id)).map((s) => s.id));
}
