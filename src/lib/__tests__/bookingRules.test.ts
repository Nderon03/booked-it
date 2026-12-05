import { bookingProblem, matchupKey, parseSide, suggest } from '@/lib/bookingRules';

describe('Book It Yourself rules', () => {
  it('reads a side as typed', () => {
    expect(parseSide('Jey Uso & Jimmy Uso')).toEqual(['Jey Uso', 'Jimmy Uso']);
    expect(parseSide(' Cody   Rhodes ')).toEqual(['Cody Rhodes']);
    expect(parseSide('A + B, C and D & A')).toEqual(['A', 'B', 'C', 'D']);
    expect(parseSide('  ')).toEqual([]);
  });

  it('knows the same matchup however it was typed', () => {
    expect(matchupKey({ a: ['Cody Rhodes'], b: ['Drew  McIntyre'] })).toBe(matchupKey({ a: ['drew mcintyre'], b: [' CODY RHODES'] }));
    expect(matchupKey({ a: ['A', 'B'], b: ['C'] })).toBe(matchupKey({ a: ['C'], b: ['b', 'a'] }));
  });

  it('says what is wrong with a booking', () => {
    expect(bookingProblem([{ a: ['A'], b: ['B'], winner: 'a' }])).toBeNull();
    expect(bookingProblem([{ a: ['A'], b: [], winner: null }])).toMatch(/both sides/);
    expect(bookingProblem([{ a: ['A'], b: ['a'], winner: null }])).toMatch(/same/);
    expect(bookingProblem([{ a: ['A'], b: ['B'], winner: null }, { a: ['b'], b: ['a'], winner: 'a' }])).toMatch(/booked twice/);
    expect(bookingProblem(Array.from({ length: 9 }, (_, i) => ({ a: [`A${i}`], b: [`B${i}`], winner: null })))).toMatch(/Up to 8/);
  });

  it('suggests roster names, best match first, skipping ones already used', () => {
    const roster = ['Cody Rhodes', 'Jacob Fatu', 'Rhea Ripley', 'Rhyno'];
    expect(suggest(roster, 'rh')).toEqual(['Rhea Ripley', 'Rhyno', 'Cody Rhodes']);
    expect(suggest(roster, 'Jey Uso & rh', ['Rhyno'])).toEqual(['Rhea Ripley', 'Cody Rhodes']);
    expect(suggest(roster, 'r')).toEqual([]);
  });
});
