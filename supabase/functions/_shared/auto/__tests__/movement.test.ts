import { bestMove, moveLine, ordinal, rankOf, withRound } from '../movement';

const m = (o: Record<string, number>) => new Map(Object.entries(o));

describe('movement', () => {
  it('ranks with shared places', () => {
    const t = m({ a: 10, b: 10, c: 5 });
    expect([rankOf(t, 'a'), rankOf(t, 'b'), rankOf(t, 'c'), rankOf(t, 'z')]).toEqual([1, 1, 3, null]);
  });
  it('adds a round onto the totals', () => {
    expect(withRound(m({ a: 3 }), m({ a: 2, b: 4 }))).toEqual(m({ a: 5, b: 4 }));
  });
  it('picks the biggest climb, then the top spot, then the best place', () => {
    const climb = { id: '1', name: 'Work', before: m({ me: 1, x: 5, y: 9 }), after: m({ me: 12, x: 6, y: 10 }) };
    const top = { id: '2', name: 'Pub', before: m({ me: 9, x: 1 }), after: m({ me: 10, x: 1 }) };
    expect(bestMove('me', [top, climb])).toEqual({ group: 'Work', from: 3, to: 1, size: 3 });
    expect(bestMove('me', [top])).toEqual({ group: 'Pub', from: 1, to: 1, size: 2 });
    expect(bestMove('me', [{ id: '3', name: 'Solo', before: m({}), after: m({ me: 1 }) }])).toBeNull();
  });
  it('says it in a line', () => {
    expect(moveLine({ group: 'Work', from: 3, to: 1, size: 3 })).toBe('You’re top of Work now.');
    expect(moveLine({ group: 'Work', from: 4, to: 2, size: 5 })).toBe('You’re up to 2nd in Work.');
    expect(moveLine({ group: 'Work', from: 2, to: 4, size: 5 })).toBe('You’ve dropped to 4th in Work.');
    expect(moveLine({ group: 'Work', from: 1, to: 1, size: 5 })).toBe('Still top of Work.');
    expect(moveLine({ group: 'Work', from: 3, to: 3, size: 5 })).toBe('You’re 3rd in Work.');
    expect(moveLine(null)).toBe('');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd']);
  });
});
