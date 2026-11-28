import { standings, hiddenShows } from '../leaderboard';
import type { ScoreRow } from '../types';

const row = (show_id: string, user_id: string, points: number): ScoreRow => ({ show_id, group_id: 'g', user_id, points, correct: 1, bold_correct: 0, first_pick_at: '2027-01-01T00:00:00Z', breakdown: [] });
const shows = [
  { id: 's1', starts_at: '2027-01-05T00:00:00Z', status: 'settled' as const },
  { id: 's2', starts_at: '2027-01-12T00:00:00Z', status: 'settled' as const },
  { id: 's3', starts_at: '2027-01-19T00:00:00Z', status: 'published' as const },
];
const scores = [row('s1', 'a', 10), row('s1', 'b', 30), row('s2', 'a', 40), row('s2', 'b', 5)];

describe('leaderboards', () => {
  it('sums settled shows', () => {
    expect(standings({ scores, shows, hiddenShowIds: new Set() }).map((s) => [s.userId, s.points])).toEqual([['a', 50], ['b', 35]]);
  });
  it('leaves out shows you have not revealed (no spoilers through the table)', () => {
    const hidden = hiddenShows(shows, new Set(['s1']), true);
    expect([...hidden]).toEqual(['s2']);
    expect(standings({ scores, shows, hiddenShowIds: hidden }).map((s) => s.userId)).toEqual(['b', 'a']);
    expect(hiddenShows(shows, new Set(), false).size).toBe(0);
  });
  it('season range and single show', () => {
    expect(standings({ scores, shows, hiddenShowIds: new Set(), range: { from: '2027-01-10T00:00:00Z', to: '2027-02-01T00:00:00Z' } })[0].userId).toBe('a');
    expect(standings({ scores, shows, hiddenShowIds: new Set(), onlyShowId: 's1' })[0].userId).toBe('b');
  });
});
