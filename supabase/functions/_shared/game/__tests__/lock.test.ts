import { cardLocksAt, isLocked, canSettle } from '../lock.ts';

describe('lock time', () => {
  it('live show locks at the bell', () => {
    expect(cardLocksAt({ startsAt: '2027-01-06T01:00:00Z' })).toBe('2027-01-06T01:00:00.000Z');
  });
  it('pre-taped show locks when taping starts, not when it airs', () => {
    expect(cardLocksAt({ startsAt: '2027-01-11T01:00:00Z', tapingStartsAt: '2027-01-04T01:00:00Z' })).toBe('2027-01-04T01:00:00.000Z');
  });
  it('emergency early lock wins', () => {
    expect(cardLocksAt({ startsAt: '2027-01-06T01:00:00Z', lockedEarlyAt: '2027-01-05T12:00:00Z' })).toBe('2027-01-05T12:00:00.000Z');
  });
  it('locked at the exact second', () => {
    expect(isLocked('2027-01-06T01:00:00Z', new Date('2027-01-06T01:00:00Z'))).toBe(true);
    expect(isLocked('2027-01-06T01:00:00Z', new Date('2027-01-06T00:59:59Z'))).toBe(false);
  });
  it('results cool down before settling, unless forced', () => {
    expect(canSettle('2027-01-06T04:00:00Z', new Date('2027-01-06T04:10:00Z'))).toBe(false);
    expect(canSettle('2027-01-06T04:00:00Z', new Date('2027-01-06T05:00:00Z'))).toBe(true);
    expect(canSettle('2027-01-06T04:00:00Z', new Date('2027-01-06T04:10:00Z'), true)).toBe(true);
  });
});
