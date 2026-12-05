import { updatedAgo } from '@/lib/ago';

describe('updatedAgo', () => {
  const now = Date.parse('2026-12-05T15:00:00Z');
  it('reads naturally', () => {
    expect(updatedAgo(now - 20_000, now)).toBe('Updated just now');
    expect(updatedAgo(now - 3 * 60_000, now)).toBe('Updated 3 min ago');
    expect(updatedAgo(now - 125 * 60_000, now)).toBe('Updated 2 hr ago');
  });
  it('is empty before the first load', () => {
    expect(updatedAgo(0, now)).toBe('');
  });
});
