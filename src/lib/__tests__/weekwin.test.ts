import { toppedBy } from '@/lib/weekwin';

describe('toppedBy', () => {
  it('is you when nobody beat you', () => {
    expect(toppedBy([{ user_id: 'a', points: 9 }, { user_id: 'me', points: 12 }], 'me')).toBe(true);
  });
  it('counts a shared top', () => {
    expect(toppedBy([{ user_id: 'a', points: 12 }, { user_id: 'me', points: 12 }], 'me')).toBe(true);
  });
  it('is not you when someone beat you, you scored nothing, or you are not there', () => {
    expect(toppedBy([{ user_id: 'a', points: 13 }, { user_id: 'me', points: 12 }], 'me')).toBe(false);
    expect(toppedBy([{ user_id: 'a', points: 0 }, { user_id: 'me', points: 0 }], 'me')).toBe(false);
    expect(toppedBy([{ user_id: 'a', points: 3 }], 'me')).toBe(false);
  });
});
