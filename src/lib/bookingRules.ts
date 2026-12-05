/**
 * Book It Yourself rules (pure). A booked match that turns up on the real card scores +3, and +2
 * more for the right winner, but only if you booked it before WWE announced it. The database
 * (booking_points) scores it the same way.
 */
export const MAX_BOOKED = 8;
export const MATCH_POINTS = 3;
export const WINNER_POINTS = 2;

export interface BookedMatch {
  a: string[];
  b: string[];
  winner: 'a' | 'b' | null;
  /** when you first booked this matchup (set by the database) */
  at?: string;
}

export interface BookableEvent {
  id: string;
  title: string;
  starts_at: string;
  locks_at: string;
  announced: number;
  booked: number;
  ple_series: string | null;
}

export interface BookingPoint {
  user_id: string;
  idx: number;
  match_key: string | null;
  on_card: boolean;
  early: boolean;
  winner_right: boolean;
  points: number;
}

export interface BookerRow {
  user_id: string;
  display_name: string;
  points: number;
  on_card: number;
  winners: number;
  booked: number;
}

/** "Cody Rhodes" → "cody rhodes" (as the database compares names). */
export const tidyName = (n: string) => n.trim().replace(/\s+/g, ' ').toLowerCase();

/** "Jey Uso & Jimmy Uso" → ["Jey Uso", "Jimmy Uso"]. */
export function parseSide(text: string): string[] {
  return [...new Set(text.split(/\s*(?:&|\+|,|\band\b)\s*/i).map((n) => n.trim().replace(/\s+/g, ' ')).filter(Boolean))].slice(0, 6);
}

export const sideText = (names: string[]) => names.join(' & ');

/** The same matchup however it was typed or which side came first. */
export function matchupKey(m: Pick<BookedMatch, 'a' | 'b'>): string {
  const side = (ns: string[]) => [...new Set(ns.map(tidyName).filter(Boolean))].sort().join('&');
  return [side(m.a), side(m.b)].sort().join('|');
}

/** What's wrong with a booking, or null if it can be saved. */
export function bookingProblem(card: BookedMatch[]): string | null {
  if (card.length > MAX_BOOKED) return `Up to ${MAX_BOOKED} matches.`;
  const seen = new Set<string>();
  for (const [i, m] of card.entries()) {
    if (!m.a.length || !m.b.length) return `Match ${i + 1} needs a name on both sides.`;
    if ([...m.a, ...m.b].some((n) => n.length > 40)) return `Match ${i + 1}: names can be up to 40 letters.`;
    const k = matchupKey(m);
    const [x, y] = k.split('|');
    if (x === y) return `Match ${i + 1}: the two sides are the same.`;
    if (seen.has(k)) return `Match ${i + 1} is booked twice.`;
    seen.add(k);
  }
  return null;
}

/** Name suggestions: roster names that start with (or contain) what you've typed, best first. */
export function suggest(roster: string[], typed: string, taken: string[] = [], limit = 5): string[] {
  const last = typed.split(/&|\+|,/).pop()?.trim().toLowerCase() ?? '';
  if (last.length < 2) return [];
  const skip = new Set(taken.map(tidyName));
  const hits = roster.filter((n) => !skip.has(tidyName(n)) && n.toLowerCase().includes(last));
  return hits.sort((p, q) => Number(!p.toLowerCase().startsWith(last)) - Number(!q.toLowerCase().startsWith(last)) || p.localeCompare(q)).slice(0, limit);
}
