import { applyReaction, tally, type Reaction } from '../reactionTally';

const r = (author: string, emoji: Reaction['emoji'], target = 't1', owner = 'o'): Reaction => ({ owner, target, author, emoji });

describe('reactions', () => {
  const list = [r('a', '🔥'), r('b', '😂'), r('c', '🔥'), r('d', '🐐', 't2'), r('e', '🔥', 't1', 'other')];
  it('counts one pick, most first, and finds yours', () => {
    expect(tally(list, 'o', 't1', 'b')).toEqual({ counts: [['🔥', 2], ['😂', 1]], mine: '😂', total: 3 });
    expect(tally(list, 'o', 't1', 'z').mine).toBeNull();
    expect(tally(list, 'o', 'nope', 'a')).toEqual({ counts: [], mine: null, total: 0 });
  });
  it('changes, adds and takes back a reaction', () => {
    expect(tally(applyReaction(list, { owner: 'o', target: 't1', author: 'b', emoji: '🔥' }), 'o', 't1', 'b').counts).toEqual([['🔥', 3]]);
    expect(tally(applyReaction(list, { owner: 'o', target: 't1', author: 'a', emoji: null }), 'o', 't1', 'a')).toMatchObject({ mine: null, total: 2 });
    expect(applyReaction([], { owner: 'o', target: 't1', author: 'x', emoji: '🧠' })).toEqual([r('x', '🧠')]);
  });
});
