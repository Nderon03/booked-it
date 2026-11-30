import { badgesFor, levelFor, LEVELS, lockStreaks, RUNGS, showXp, statsFor } from '../progress';
import type { ScoreRow } from '../types';

type B = ScoreRow['breakdown'][number];
const pick = (correct: boolean, share = 0.5, extra: Partial<B> = {}): B => ({ questionId: 'q', optionId: 'o', correct, isLock: false, void: false, share, points: correct ? 10 : 0, ...extra });
const row = (show: string, user: string, points: number, breakdown: B[] = [], bold = 0): ScoreRow => ({ show_id: show, group_id: null, user_id: user, points, correct: breakdown.filter((b) => b.correct).length, bold_correct: bold, first_pick_at: '2027-01-01T00:00:00Z', breakdown });

describe('XP', () => {
  it('turning up + points + bold calls + a landed Lock', () => {
    expect(showXp(row('s', 'u', 40, [pick(true, 0.2, { isLock: true })], 1))).toBe(20 + 40 + 10 + 15);
  });
  it('a negative night never takes XP away', () => {
    expect(showXp(row('s', 'u', -25))).toBe(20);
  });
});

describe('levels (the ladder)', () => {
  it('starts as a Rookie at the bottom', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, title: 'Rookie', rungs: 0, toNext: 100, nextTitle: 'Opening Match' });
  });
  it('climbs rungs within a level and levels up at the threshold', () => {
    expect(levelFor(50).rungs).toBe(RUNGS / 2);
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100)).toMatchObject({ level: 2, title: 'Opening Match', rungs: 0 });
  });
  it('tops out as a Hall of Famer with the briefcase', () => {
    const top = levelFor(999999);
    expect(top).toMatchObject({ level: LEVELS.length, title: 'Hall of Famer', next: null, toNext: 0, rungs: RUNGS, progress: 1 });
  });
});

describe('stats', () => {
  const rows = [
    row('s1', 'me', 50, [pick(true), pick(false), pick(true, 0.5, { void: true })]),
    row('s1', 'them', 20, [pick(true)]),
    row('s2', 'me', -5, [pick(false, 0.5, { isLock: true })]),
    row('s2', 'them', 30, [pick(true)]),
    { ...row('s2', 'me', 999), group_id: 'g' }, // group rows are ignored (no double counting)
  ];
  it('counts only my global rows; void picks are left out of accuracy', () => {
    const s = statsFor('me', rows);
    expect(s).toMatchObject({ shows: 2, points: 45, correct: 1, picks: 3, locksPlayed: 1, locksLanded: 0, showWins: 1 });
    expect(s.accuracy).toBeCloseTo(1 / 3);
    expect(s.bestShow).toEqual({ showId: 's1', points: 50 });
  });
  it('nobody has stats they did not earn', () => {
    expect(statsFor('new', rows)).toMatchObject({ shows: 0, points: 0, xp: 0, accuracy: 0, bestShow: null, showWins: 0 });
    expect(badgesFor('new', rows).filter((b) => b.earned)).toEqual([]);
  });
});

describe('badges', () => {
  it('are earned from real results only', () => {
    const rows = [row('s1', 'me', 80, [pick(true, 0.05, { isLock: true }), pick(true), pick(true), pick(true), pick(true)], 1), row('s1', 'x', 10)];
    const earned = badgesFor('me', rows).filter((b) => b.earned).map((b) => b.key);
    expect(earned).toEqual(['perfect', 'blinder', 'show-stealer']);
  });
  it('upgrade Bronze → Silver → Gold → Hall of Fame as you do it again', () => {
    const perfect = (n: number) => Array.from({ length: n }, (_, i) => row(`s${i}`, 'me', 50, [pick(true), pick(true), pick(true)]));
    const at = (n: number) => badgesFor('me', perfect(n)).find((b) => b.key === 'perfect')!;
    expect(at(0)).toMatchObject({ tier: 0, tierName: null, next: 1, earned: false });
    expect(at(1)).toMatchObject({ tier: 1, tierName: 'Bronze', next: 3 });
    expect(at(3)).toMatchObject({ tier: 2, tierName: 'Silver', next: 10 });
    expect(at(25)).toMatchObject({ tier: 4, tierName: 'Hall of Fame', next: null });
  });
  it('lock streaks count Locks that landed in a row, in show order', () => {
    const start = new Map([['a', '2026-01-01'], ['b', '2026-01-02'], ['c', '2026-01-03'], ['d', '2026-01-04']]);
    const rows = [
      row('c', 'me', 10, [pick(true, 0.5, { isLock: true })]),
      row('a', 'me', 10, [pick(true, 0.5, { isLock: true })]),
      row('b', 'me', 10, [pick(true, 0.5, { isLock: true })]),
      row('d', 'me', 10, [pick(false, 0.5, { isLock: true })]),
    ];
    expect(lockStreaks('me', rows, start)).toEqual({ best: 3, current: 0 });
  });
  it('DEEP CUT and group badges use the numbers they are given', () => {
    const b = badgesFor('me', [], { deepcut: { days: 40, best_streak: 31, unique_answers: 12, weekly_wins: 0 }, headToHeadWins: 1, weekStreakBest: 4 });
    const t = Object.fromEntries(b.map((x) => [x.key, x.tierName]));
    expect(t).toMatchObject({ 'deep-diver': 'Silver', 'deepest-cut': 'Silver', 'dc-champ': null, 'head-to-head': 'Bronze', 'week-streak': 'Bronze' });
  });
});
