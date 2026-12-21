/**
 * When an auto-found show goes live for picks.
 * Weekly shows (Raw/SmackDown) are often only partly announced on the day, so one match isn't a card:
 * wait for at least 2 matches, or go live anyway 3 hours before the bell with whatever there is (at least 1).
 */
const HOUR = 3600_000;
export const WEEKLY_MIN_MATCHES = 2;
export const WEEKLY_PUBLISH_ANYWAY_HOURS = 3;

export function readyToPublish(p: { kind: string; questions: number; matches: number; startsAt: string; now: number }): boolean {
  const untilBell = Date.parse(p.startsAt) - p.now;
  if (p.questions <= 0 || untilBell >= 7 * 24 * HOUR) return false;
  if (p.kind !== 'raw' && p.kind !== 'smackdown') return true;
  if (p.matches < 1) return false; // a briefcase question alone is not a card
  return p.matches >= WEEKLY_MIN_MATCHES || untilBell <= WEEKLY_PUBLISH_ANYWAY_HOURS * HOUR;
}
