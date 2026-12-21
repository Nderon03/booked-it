import { groupCallMessage, groupCalls } from '../watchAlong.ts';

const groupNames = new Map([['g1', 'The Lads'], ['g2', 'Work']]);
const picks = [
  { user_id: 'a', option_id: 'win' }, { user_id: 'b', option_id: 'win' }, { user_id: 'c', option_id: 'lose' },
  { user_id: 'd', option_id: 'lose' },
];
const memberships = [
  { group_id: 'g1', user_id: 'a' }, { group_id: 'g1', user_id: 'b' }, { group_id: 'g1', user_id: 'c' },
  { group_id: 'g2', user_id: 'a' }, { group_id: 'g2', user_id: 'd' },
];

describe('Watch-along pushes', () => {
  it('tells each group how many called it, each person once, from their biggest group', () => {
    const calls = groupCalls({ correctOptionIds: ['win'], picks, memberships, groupNames, spoilerOk: new Set(['a', 'b', 'c', 'd']) });
    expect(calls).toEqual([
      { groupId: 'g1', groupName: 'The Lads', right: 2, total: 3, users: ['a', 'b', 'c'] },
      { groupId: 'g2', groupName: 'Work', right: 1, total: 2, users: ['d'] },
    ]);
  });
  it('never tells anyone with Spoiler Shield on', () => {
    const calls = groupCalls({ correctOptionIds: ['win'], picks, memberships, groupNames, spoilerOk: new Set(['c']) });
    expect(calls.flatMap((x) => x.users)).toEqual(['c']);
  });
  it('a group needs two pickers to be worth a message', () => {
    expect(groupCalls({ correctOptionIds: ['win'], picks: [picks[0]], memberships, groupNames, spoilerOk: new Set(['a']) })).toEqual([]);
  });
  it('says it plainly, without naming the winner', () => {
    const c = { groupId: 'g1', groupName: 'The Lads', right: 2, total: 3, users: [] };
    expect(groupCallMessage(c, 'Gable vs Cass')).toEqual({ title: 'The Lads: Gable vs Cass', body: '2 of 3 called it. Tap to see who.' });
    expect(groupCallMessage({ ...c, right: 3 }, 'X').body).toBe('All 3 of you called it. Tap to see who.');
    expect(groupCallMessage({ ...c, right: 0 }, 'X').body).toBe('None of the 3 of you called it. Tap to see who.');
  });
});
