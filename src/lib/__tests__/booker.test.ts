import { bookerTable, earlyBonusNow, isBooker } from '../booker';
import type { ScoreRow, Show } from '../types';

const show = (id: string, over: Partial<Show> = {}): Show => ({
  id, kind: 'futures', title: id, starts_at: '2027-02-06T16:00:00Z', ends_at: '2027-02-06T21:00:00Z', taping_starts_at: null, locked_early_at: null,
  locks_at: '2027-02-06T16:00:00Z', opens_at: '2026-12-22T16:00:00Z', status: 'settled', settled_at: null, result_source_urls: [], auto_key: `booker-${id}`, ...over,
});
const score = (show_id: string, user_id: string, points: number): ScoreRow => ({ show_id, user_id, points, group_id: null, correct: 1, bold_correct: 0, first_pick_at: '2026-12-23T00:00:00Z', breakdown: [] });

describe('Booker in the app', () => {
  it('knows a Booker card from a hand-made futures card or a normal show', () => {
    expect(isBooker(show('a'))).toBe(true);
    expect(isBooker(show('b', { auto_key: null }))).toBe(false);
    expect(isBooker(show('c', { kind: 'ple' }))).toBe(false);
  });
  it('the Booker table only counts Booker cards, and hides unrevealed ones', () => {
    const shows = [show('b1'), show('b2'), show('raw', { kind: 'raw', auto_key: null })];
    const scores = [score('b1', 'u1', 40), score('b2', 'u1', 10), score('raw', 'u2', 500), score('b1', 'u2', 30)];
    expect(bookerTable(scores, shows, new Set()).map((r) => [r.userId, r.points])).toEqual([['u1', 50], ['u2', 30]]);
    expect(bookerTable(scores, shows, new Set(['b1'])).map((r) => [r.userId, r.points])).toEqual([['u1', 10]]);
  });
  it('the early-call bonus shrinks from ×1.5 to ×1 as the event gets closer', () => {
    const s = show('a');
    expect(earlyBonusNow(s, Date.parse('2026-12-22T16:00:00Z'))).toBe(1.5);
    expect(earlyBonusNow(s, Date.parse('2027-01-14T16:00:00Z'))).toBe(1.25);
    expect(earlyBonusNow(s, Date.parse('2027-02-06T16:00:00Z'))).toBe(1);
  });
});
