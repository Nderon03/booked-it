import { onAir } from '../onair';

const H = 3600_000;
const now = Date.parse('2026-12-01T02:00:00Z'); // Raw is on (8pm–10pm ET = 01:00–03:00 UTC)
const show = (id: string, startH: number, lenH = 2, extra = {}) => ({
  id, status: 'published' as const, cancelled: false,
  starts_at: new Date(now + startH * H).toISOString(),
  ends_at: new Date(now + (startH + lenH) * H).toISOString(),
  locks_at: new Date(now + (startH - 1) * H).toISOString(),
  ...extra,
});

test('a show on air beats the next upcoming one', () => {
  const r = onAir([show('smackdown', 90), show('raw', -1)], now);
  expect(r).toMatchObject({ show: { id: 'raw' }, phase: 'live' });
});

test('picks closed before the bell = starting; after the end = results (until scored)', () => {
  expect(onAir([show('raw', 0.5)], now)?.phase).toBe('starting');
  expect(onAir([show('raw', -3)], now)?.phase).toBe('results');
  expect(onAir([show('raw', -3, 2, { status: 'settled' })], now)).toBeNull();
  expect(onAir([show('raw', -20)], now)).toBeNull(); // long over: drops off
  expect(onAir([show('smackdown', 90)], now)).toBeNull(); // nothing on
});
