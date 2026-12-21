import { cardStillFilling } from '../cardStatus';

const now = Date.parse('2026-12-21T20:00:00Z');
const raw = { kind: 'raw' as const, locks_at: '2026-12-22T01:00:00Z' };
const wwe = { source_url: 'https://www.wwe.com/shows/raw/2026-12-21/x' };
const fightful = { source_url: 'https://www.fightful.com/wrestling/wwe-raw-preview-12-21/#roxanne-perez-vs-becky-lynch' };

describe('card still being announced', () => {
  it('a weekly card taken from another site is still filling', () => {
    expect(cardStillFilling(raw, [fightful], now)).toBe(true);
  });
  it('fewer than 3 matches is still filling, even from WWE.com', () => {
    expect(cardStillFilling(raw, [wwe, wwe], now)).toBe(true);
  });
  it('3+ matches with WWE.com previews is a full card', () => {
    expect(cardStillFilling(raw, [wwe, wwe, fightful], now)).toBe(false);
  });
  it('never once picks have closed, and never for PLEs', () => {
    expect(cardStillFilling({ ...raw, locks_at: '2026-12-21T19:00:00Z' }, [fightful], now)).toBe(false);
    expect(cardStillFilling({ kind: 'ple' as const, locks_at: raw.locks_at }, [], now)).toBe(false);
  });
});
