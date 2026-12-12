/**
 * When picks close. The rule: the earliest moment the result could be known publicly.
 * Live shows lock at the bell; pre-taped shows lock when taping starts; an admin can always lock
 * earlier (spoilers leaked). Questions can carry their own earlier lock (futures).
 */
export interface LockInput {
  startsAt: string;
  /** set for pre-taped shows */
  tapingStartsAt?: string | null;
  /** admin emergency lock */
  lockedEarlyAt?: string | null;
}

export function cardLocksAt({ startsAt, tapingStartsAt, lockedEarlyAt }: LockInput): string {
  const times = [startsAt, tapingStartsAt, lockedEarlyAt].filter((t): t is string => !!t).map((t) => Date.parse(t));
  return new Date(Math.min(...times)).toISOString();
}

export function isLocked(locksAt: string, now: Date = new Date()): boolean {
  return now.getTime() >= Date.parse(locksAt);
}

/** Results are held this long after the show ends, to catch reversed decisions and source edits. */
export const SETTLE_COOLDOWN_MINUTES = 20;
/** Corrections are accepted for this long after a show; then results are final. */
export const CORRECTION_WINDOW_DAYS = 7;

export function canSettle(endsAt: string, now: Date = new Date(), force = false): boolean {
  return force || now.getTime() >= Date.parse(endsAt) + SETTLE_COOLDOWN_MINUTES * 60_000;
}
