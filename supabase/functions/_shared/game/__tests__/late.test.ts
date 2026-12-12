import { closesAt, firstResultAt, lateEligible } from '../late.ts';
import { KICKOFF_LEAD_MINUTES, kickoffLock } from '../../auto/announcements.ts';
import { KICKOFF_LEAD_MINUTES as LATE_KICKOFF } from '../late.ts';
import { scoreCard } from '../scoring.ts';

const show = { kind: 'ple', locksAt: '2026-12-12T12:00:00Z', startsAt: '2026-12-12T12:00:00Z' };
const winner = { matchKey: 'main' };
const rep = (matchKey: string, at: string, answer: unknown = ['opt']) => ({ matchKey, answer, createdAt: at });

describe('late picks: matches stay open after the bell until their result is near', () => {
  it('a normal match on a live show can be picked late', () => {
    expect(lateEligible(show, winner, { stipulation: 'standard' })).toBe(true);
    expect(lateEligible({ ...show, kind: 'raw' }, winner, { stipulation: 'no_dq' })).toBe(true);
  });

  it('never on pre-taped shows, cards closed early, futures, or long matches', () => {
    expect(lateEligible({ ...show, tapingStartsAt: '2026-12-12T10:00:00Z' }, winner, { stipulation: 'standard' })).toBe(false);
    expect(lateEligible({ ...show, lockedEarlyAt: '2026-12-12T09:15:00Z' }, winner, { stipulation: 'standard' })).toBe(false);
    expect(lateEligible({ ...show, kind: 'futures' }, winner, { stipulation: 'standard' })).toBe(false);
    for (const s of ['rumble', 'elimination_chamber', 'wargames', 'survivor_series', 'battle_royal', 'gauntlet']) expect(lateEligible(show, winner, { stipulation: s })).toBe(false);
  });

  it('a card that closes at its Kickoff pre-show still has late picks; a spoiler lock does not', () => {
    expect(LATE_KICKOFF).toBe(KICKOFF_LEAD_MINUTES);
    expect(lateEligible({ ...show, hasKickoff: true, lockedEarlyAt: kickoffLock(show.startsAt) }, winner, { stipulation: 'standard' })).toBe(true);
    // an admin's "lock now" that happens to be an hour before the bell, on a card with no Kickoff match
    expect(lateEligible({ ...show, lockedEarlyAt: kickoffLock(show.startsAt) }, winner, { stipulation: 'standard' })).toBe(false);
    expect(lateEligible({ ...show, lockedEarlyAt: '2026-12-12T11:30:00Z' }, winner, { stipulation: 'standard' })).toBe(false);
    expect(lateEligible(show, winner, { stipulation: 'standard', isKickoff: true })).toBe(false);
  });

  it('never for card-wide questions (title changes, any DQ) or ones confirmed by hand', () => {
    expect(lateEligible(show, { matchKey: null }, { stipulation: 'standard' })).toBe(false);
    expect(lateEligible(show, { matchKey: 'main', derived: 'any_dq' }, { stipulation: 'standard' })).toBe(false);
    expect(lateEligible(show, { matchKey: 'main', adminConfirmOnly: true }, { stipulation: 'standard' })).toBe(false);
  });

  it('closes 25 minutes before the first result came in (never before the bell)', () => {
    const reports = [rep('main', '2026-12-12T15:10:00Z'), rep('main', '2026-12-12T15:03:00Z'), rep('opener', '2026-12-12T12:20:00Z')];
    expect(closesAt(show, winner, { stipulation: 'standard' }, reports)).toBe('2026-12-12T14:38:00.000Z');
    expect(closesAt(show, { matchKey: 'opener' }, { stipulation: 'standard' }, reports)).toBe('2026-12-12T12:00:00.000Z');
  });

  it('a site that "can\'t tell" is not a result; no result at all means nothing late counts', () => {
    expect(firstResultAt('main', [rep('main', '2026-12-12T13:00:00Z', null), rep('main', '2026-12-12T13:00:00Z', 'void')])).toBeNull();
    expect(closesAt(show, winner, { stipulation: 'standard' }, [])).toBe(show.locksAt);
  });

  it('scoring: a late pick early enough counts, one too close to the finish does not', () => {
    const closes = closesAt(show, winner, { stipulation: 'standard' }, [rep('main', '2026-12-12T15:03:00Z')]);
    const q = { id: 'q', status: 'settled' as const, correctOptionIds: ['a'], options: [{ id: 'a', points: 10, lockPenalty: 0 }, { id: 'b', points: 10, lockPenalty: 0 }], lockable: true, locksAt: closes };
    const pick = (userId: string, at: string) => ({ userId, questionId: 'q', optionId: 'a', isLock: false, pickedAt: at });
    const out = scoreCard({ questions: [q], allPicks: [pick('before', '2026-12-12T11:00:00Z'), pick('early', '2026-12-12T13:30:00Z'), pick('tooLate', '2026-12-12T14:50:00Z')], members: null });
    const pts = Object.fromEntries(out.map((s) => [s.userId, s.points]));
    expect(pts.before).toBeGreaterThan(0);
    expect(pts.early).toBeGreaterThan(0);
    expect(pts.tooLate ?? 0).toBe(0);
  });
});
