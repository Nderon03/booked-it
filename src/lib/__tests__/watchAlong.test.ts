import { watchAlong } from '../watchAlong';

const questions = [{ id: 'w1', kind: 'winner' }, { id: 'f1', kind: 'finish' }, { id: 'w2', kind: 'winner' }];
const picks = [
  { user_id: 'amy', question_id: 'w1', option_id: 'a' }, { user_id: 'amy', question_id: 'f1', option_id: 'pin' }, { user_id: 'amy', question_id: 'w2', option_id: 'c' },
  { user_id: 'ben', question_id: 'w1', option_id: 'b' }, { user_id: 'ben', question_id: 'f1', option_id: 'pin' },
];

describe('Watch-along tally', () => {
  it('counts calls that have a result, dots per match in card order, best first', () => {
    const live = new Map([['w1', { option_ids: ['a'], confirmed: true }], ['f1', { option_ids: ['pin'], confirmed: false }]]);
    const rows = watchAlong({ questions, picks, members: ['ben', 'amy', 'cat'], live });
    expect(rows.map((r) => [r.userId, r.right, r.wrong])).toEqual([['amy', 2, 0], ['ben', 1, 1]]);
    expect(rows[0].dots).toEqual([{ dot: 'right', early: false }, { dot: 'waiting', early: false }]);
    expect(rows[1].dots).toEqual([{ dot: 'wrong', early: false }, { dot: 'none', early: false }]);
  });
  it('marks a result from just one site as early', () => {
    const live = new Map([['w1', { option_ids: ['b'], confirmed: false }]]);
    expect(watchAlong({ questions, picks, members: ['ben'], live })[0].dots[0]).toEqual({ dot: 'right', early: true });
  });
  it('people in the group who made no picks are left out', () => {
    expect(watchAlong({ questions, picks, members: ['cat'], live: new Map() })).toEqual([]);
  });
});
