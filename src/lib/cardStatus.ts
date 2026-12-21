/** Is a weekly show's card still being announced? Pure; see __tests__/cardStatus.test.ts. */
import type { MatchRow, Show } from './types';

/**
 * Raw/SmackDown before picks close, while WWE.com hasn't posted its own match previews
 * (the card came from another site) or there are fewer than 3 matches: more are likely to be added.
 */
export function cardStillFilling(show: Pick<Show, 'kind' | 'locks_at'>, matches: Pick<MatchRow, 'source_url'>[], now: number): boolean {
  if (show.kind !== 'raw' && show.kind !== 'smackdown') return false;
  if (Date.parse(show.locks_at) <= now) return false;
  const fromWwe = matches.some((m) => (m.source_url ?? '').startsWith('https://www.wwe.com/'));
  return !fromWwe || matches.length < 3;
}
