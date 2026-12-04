import { seasonAwards } from '../awards';
import type { ScoreRow } from '../types';

const pick = (correct: boolean, isLock = false, v = false) => ({ questionId: 'q', optionId: 'o', correct, isLock, void: v, share: 0, points: 0 });
const row = (user: string, show: string, points: number, picks: ReturnType<typeof pick>[], bold = 0): ScoreRow =>
  ({ show_id: show, group_id: 'g', user_id: user, points, correct: picks.filter((p) => p.correct).length, bold_correct: bold, first_pick_at: '', breakdown: picks });

describe('seasonAwards', () => {
  const rows = [
    row('a', 's1', 50, [pick(true, true), pick(true), pick(true)], 1),
    row('a', 's2', 20, [pick(false), pick(true)]),
    row('b', 's1', 30, [pick(true, true), pick(false)], 2),
    row('b', 's2', 30, [pick(true, true), pick(false)]),
    row('c', 's1', 5, [pick(false), pick(false, false, true)]),
    row('c', 's2', 10, [pick(true)]),
  ];
  const awards = seasonAwards(rows);
  const get = (k: string) => awards.find((x) => x.key === k);

  it('crowns the most points and gives the spoon to the fewest', () => {
    expect(get('champion')?.winners).toEqual(['a']);
    expect(get('spoon')?.winners).toEqual(['c']);
  });
  it('counts landed Locks, bold calls, perfect cards and the best night', () => {
    expect(get('lock')).toMatchObject({ winners: ['b'], value: '2 Locks' });
    expect(get('bold')?.winners).toEqual(['b']);
    expect(get('perfect')?.winners).toEqual(['a']);
    expect(get('night')).toMatchObject({ winners: ['a'], value: '50 pts' });
  });
  it('follows the table when given one, and leaves out awards nobody earned', () => {
    const t = seasonAwards(rows, new Map([['a', 10], ['b', 90], ['c', 40]]));
    expect(t.find((x) => x.key === 'champion')?.winners).toEqual(['b']);
    expect(t.find((x) => x.key === 'spoon')?.winners).toEqual(['a']);
    expect(seasonAwards([row('a', 's1', 0, [pick(false)])]).map((x) => x.key)).toEqual(['champion']);
  });
});
