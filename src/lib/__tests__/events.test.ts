import { eventTier } from '../events';

const field = (event: string, pts: number[]) => pts.map((points, i) => ({ event, user_id: `u${i}`, points }));

describe('PLE rewards', () => {
  it('tiers by finish, and needs enough players for the top tiers', () => {
    const rows = field('mon', [90, 70, 50, 30, 10, 5]); // u0 wins, u2 3rd, u3 4th of 6
    expect(eventTier('u0', rows)).toBe(4);
    expect(eventTier('u2', rows)).toBe(3);
    expect(eventTier('u3', rows)).toBe(1); // 4th of 6 isn't top half (3)
    expect(eventTier('u1', field('x', [10, 20, 5, 1]))).toBe(2); // 1st of 4: top half, too few for top 3
    expect(eventTier('u0', field('x', [99]))).toBe(1); // alone: just played
    expect(eventTier('nobody', rows)).toBe(0);
  });
  it('sections add up per weekend, ties share a win, and the best event counts', () => {
    const rows = [...field('a', [10, 10, 5, 5, 1]), { event: 'a', user_id: 'u1', points: 3 }, ...field('b', [50, 60, 1, 1, 1])];
    expect(eventTier('u0', rows)).toBe(3); // a: u1 has 13, u0 10 → 2nd; b: 2nd → still 3
    expect(eventTier('u1', rows)).toBe(4);
    expect(eventTier('u0', field('t', [40, 40, 1, 1, 1]))).toBe(4);
  });
});
