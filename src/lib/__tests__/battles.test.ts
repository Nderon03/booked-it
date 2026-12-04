import { battleBoard, weekEnds, weekOf } from '@/lib/battles';

describe('weekOf', () => {
  it('gives the Monday (UTC) of the week', () => {
    expect(weekOf('2026-12-04T12:00:00Z')).toBe('2026-11-30'); // a Friday
    expect(weekOf('2026-11-30T00:00:00Z')).toBe('2026-11-30'); // Monday midnight
    expect(weekOf('2026-12-06T23:59:00Z')).toBe('2026-11-30'); // Sunday night
    expect(weekOf('2026-12-07T03:00:00Z')).toBe('2026-12-07');
    expect(weekOf('2026-12-07T03:00:00Z', 5)).toBe('2026-11-30'); // a Sunday-night US show, shifted back
  });
  it('ends next Monday', () => {
    expect(weekEnds('2026-11-30').toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });
});

describe('battleBoard', () => {
  const pts: Record<string, number> = { 'me:w1': 10, 'a:w1': 7, 'me:w2': 5, 'b:w2': 9, 'me:w3': 8, 'a:w3': 8, 'me:w4': 3, 'a:w4': 12 };
  const points = (u: string, w: string) => pts[`${u}:${w}`] ?? 0;
  const battles = [
    { week: 'w1', user_a: 'a', user_b: 'me', started_by: 'me' },
    { week: 'w2', user_a: 'b', user_b: 'me', started_by: 'b' },
    { week: 'w3', user_a: 'a', user_b: 'me', started_by: 'a' },
    { week: 'w4', user_a: 'a', user_b: 'me', started_by: 'me' },
    { week: 'w1', user_a: 'x', user_b: 'y', started_by: 'x' }, // not mine
  ];
  it('builds your record against each friend from finished weeks, and shows this week live', () => {
    const r = battleBoard(battles, 'me', points, 'w4');
    expect(r.records.get('a')).toEqual({ wins: 1, losses: 0, draws: 1 });
    expect(r.records.get('b')).toEqual({ wins: 0, losses: 1, draws: 0 });
    expect(r.last).toEqual({ week: 'w3', opponent: 'a', me: 8, them: 8, outcome: 'drew' });
    expect(r.current).toEqual({ week: 'w4', opponent: 'a', me: 3, them: 12, startedByMe: true });
  });
  it('nothing on this week', () => {
    expect(battleBoard(battles, 'me', points, 'w9').current).toBeNull();
    expect(battleBoard([], 'me', points, 'w1')).toEqual({ current: null, last: null, records: new Map() });
  });
});
