/** Which show is "on" right now, for the top of the home screen. Pure; see __tests__/onair.test.ts. */
import type { Show } from './types';

export type OnAirPhase = 'starting' | 'live' | 'results';

/**
 * A published (not yet scored) show whose picks have closed:
 *   starting — picks closed, bell not rung yet (Kickoff lock / taped shows)
 *   live     — between the bell and the scheduled end
 *   results  — show's over, results being confirmed (for up to 12 hours)
 * If two overlap, the one that started most recently wins.
 */
export function onAir(shows: Pick<Show, 'id' | 'status' | 'locks_at' | 'starts_at' | 'ends_at' | 'cancelled'>[], now: number): { show: (typeof shows)[number]; phase: OnAirPhase } | null {
  const hits = shows
    .filter((s) => s.status === 'published' && !s.cancelled && Date.parse(s.locks_at) <= now && now < Date.parse(s.ends_at) + 12 * 3600_000)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  const show = hits[0];
  if (!show) return null;
  const phase: OnAirPhase = now < Date.parse(show.starts_at) ? 'starting' : now < Date.parse(show.ends_at) ? 'live' : 'results';
  return { show, phase };
}
