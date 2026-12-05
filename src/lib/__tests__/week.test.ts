import { lastWeek } from '../week';

describe('lastWeek', () => {
  it('is the Monday-to-Monday before this week', () => {
    const w = lastWeek(new Date(2026, 11, 9, 14, 0)); // Wednesday 9 Dec
    expect(new Date(w.from)).toEqual(new Date(2026, 10, 30));
    expect(new Date(w.to)).toEqual(new Date(2026, 11, 7));
    expect(w.key).toBe('2026-11-30');
  });
  it('treats Sunday as the end of the week', () => {
    const w = lastWeek(new Date(2026, 11, 6, 23, 0)); // Sunday 6 Dec
    expect(new Date(w.to)).toEqual(new Date(2026, 10, 30));
  });
});
