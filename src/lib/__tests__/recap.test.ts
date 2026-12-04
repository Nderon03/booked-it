import { ordinal, recapNumbers } from '@/lib/recap';

const b = (correct: boolean, share: number, isLock = false, v = false) => ({ questionId: 'q', optionId: 'o', correct, isLock, void: v, share, points: 0 });

describe('recapNumbers', () => {
  it('adds up the season (global rows, this season only) and finds the best bits', () => {
    const r = recapNumbers([
      { show_id: 's1', group_id: null, points: 30, bold_correct: 1, breakdown: [b(true, 0.5, true), b(true, 0.12), b(false, 0.3)] },
      { show_id: 's2', group_id: null, points: 12, bold_correct: 0, breakdown: [b(false, 0.6), b(true, 0.05, false, true)] },
      { show_id: 's2', group_id: 'g', points: 99, bold_correct: 4, breakdown: [b(true, 0.01)] },
      { show_id: 'old', group_id: null, points: 80, bold_correct: 3, breakdown: [b(true, 0.02)] },
    ], new Set(['s1', 's2']));
    expect(r.points).toBe(42);
    expect(r.shows).toBe(2);
    expect(r.accuracy).toBeCloseTo(2 / 4);
    expect(r.boldCalls).toBe(1);
    expect(r.bestShow).toEqual({ id: 's1', points: 30 });
    expect(r.boldest).toEqual({ show: 's1', share: 0.12 });
    expect(r.locksLanded).toBe(1);
  });
  it('copes with nothing yet', () => {
    expect(recapNumbers([], new Set())).toMatchObject({ points: 0, shows: 0, accuracy: 0, bestShow: null, boldest: null });
  });
  it('says 1st, 2nd, 3rd, 11th, 22nd', () => {
    expect([1, 2, 3, 11, 22, 103].map(ordinal)).toEqual(['1st', '2nd', '3rd', '11th', '22nd', '103rd']);
  });
});
