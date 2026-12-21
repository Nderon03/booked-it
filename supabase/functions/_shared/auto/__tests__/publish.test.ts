import { readyToPublish } from '../publish.ts';

const bell = '2026-12-22T01:00:00Z';
const at = (hoursBefore: number) => Date.parse(bell) - hoursBefore * 3600_000;

describe('when a show goes live for picks', () => {
  it('a weekly show with one match waits until 3 hours before the bell', () => {
    expect(readyToPublish({ kind: 'raw', questions: 4, matches: 1, startsAt: bell, now: at(10) })).toBe(false);
    expect(readyToPublish({ kind: 'raw', questions: 4, matches: 1, startsAt: bell, now: at(3) })).toBe(true);
  });
  it('a weekly show with two matches goes live straight away', () => {
    expect(readyToPublish({ kind: 'smackdown', questions: 6, matches: 2, startsAt: bell, now: at(30) })).toBe(true);
  });
  it('briefcase questions alone never make a weekly card', () => {
    expect(readyToPublish({ kind: 'raw', questions: 2, matches: 0, startsAt: bell, now: at(1) })).toBe(false);
  });
  it('PLEs keep the old rule (any question, within a week)', () => {
    expect(readyToPublish({ kind: 'ple', questions: 2, matches: 1, startsAt: bell, now: at(100) })).toBe(true);
    expect(readyToPublish({ kind: 'ple', questions: 2, matches: 1, startsAt: bell, now: at(24 * 8) })).toBe(false);
    expect(readyToPublish({ kind: 'ple', questions: 0, matches: 0, startsAt: bell, now: at(5) })).toBe(false);
  });
});
