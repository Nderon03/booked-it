/**
 * Late picks: once a live show starts, a match that hasn't happened yet stays open to pick. Nobody
 * can see the exact bell of each match, so the fair rule is about its result instead: a pick made
 * after the show starts only counts if it was made at least 25 minutes before that match's result
 * first came in. Picks close for good once a result is in.
 *
 * Only on live Raw / SmackDown / Premium Live Events (not pre-taped shows, not a card closed early
 * because of spoilers; a card that closes at its Kickoff pre-show is fine), only for picks you hadn't made before the bell (no changing),
 * never the Lock, and never long matches where things are known well before the end (the Rumble,
 * Elimination Chamber, WarGames, Survivor Series, battle royals, gauntlets) or Kickoff matches.
 * The database applies the same rule (public.late_pick_open). Pure; see __tests__/late.test.ts.
 */
export const LATE_MARGIN_MINUTES = 25;
/** A card with a Kickoff match closes this long before the main show (auto/announcements.ts). */
export const KICKOFF_LEAD_MINUTES = 60;
export const LONG_MATCHES = ['rumble', 'elimination_chamber', 'survivor_series', 'wargames', 'battle_royal', 'gauntlet'];

export interface LateShow { kind: string; locksAt: string; startsAt: string; tapingStartsAt?: string | null; lockedEarlyAt?: string | null; /** the card has a Kickoff match */ hasKickoff?: boolean }
export interface LateQuestion { matchKey: string | null; derived?: string | null; mirrorOf?: string | null; adminConfirmOnly?: boolean }
export interface LateMatch { stipulation: string; isKickoff?: boolean }
export interface LateReport { matchKey: string | null; answer: unknown; createdAt: string }

/** Can this question be picked after the bell at all (before its match has a result)? */
export function lateEligible(show: LateShow, q: LateQuestion, match: LateMatch | null | undefined): boolean {
  if (!['raw', 'smackdown', 'ple'].includes(show.kind)) return false;
  if (show.tapingStartsAt) return false;
  // closed early: only the Kickoff close (a card with a Kickoff match, exactly an hour before the bell) keeps late picks
  if (show.lockedEarlyAt && (!show.hasKickoff || Math.abs(Date.parse(show.lockedEarlyAt) - (Date.parse(show.startsAt) - KICKOFF_LEAD_MINUTES * 60_000)) > 60_000)) return false;
  if (!q.matchKey || q.derived || q.mirrorOf || q.adminConfirmOnly) return false;
  return !!match && !match.isKickoff && !LONG_MATCHES.includes(match.stipulation);
}

/** When this match's result first came in (a site naming an answer), or null. */
export function firstResultAt(matchKey: string, reports: LateReport[]): number | null {
  const times = reports.filter((r) => r.matchKey === matchKey && Array.isArray(r.answer)).map((r) => Date.parse(r.createdAt));
  return times.length ? Math.min(...times) : null;
}

/**
 * The last moment a pick on this question counts. Before the bell always counts; after it, only
 * up to 25 minutes before the match's first result (no result on record: nothing after the bell).
 */
export function closesAt(show: LateShow, q: LateQuestion, match: LateMatch | null | undefined, reports: LateReport[]): string {
  if (!lateEligible(show, q, match)) return show.locksAt;
  const first = firstResultAt(q.matchKey!, reports);
  const lock = Date.parse(show.locksAt);
  if (first === null) return show.locksAt;
  return new Date(Math.max(lock, first - LATE_MARGIN_MINUTES * 60_000)).toISOString();
}
