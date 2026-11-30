import { scoreCard, rankScores, bestReceipt, boldMultiplier, earlyMultiplier, lockMultiplier, type ScoringQuestion, type ScoringPick, type Member } from '../scoring.ts';

const LOCK = '2027-01-31T23:00:00.000Z';
const before = (min: number) => new Date(Date.parse(LOCK) - min * 60_000).toISOString();

const q = (id: string, correct: string[] | 'void', opts: [string, number, number?][] = [['a', 10], ['b', 10]], extra: Partial<ScoringQuestion> = {}): ScoringQuestion => ({
  id,
  status: correct === 'void' ? 'void' : 'settled',
  correctOptionIds: correct === 'void' ? [] : correct,
  options: opts.map(([oid, points, pen]) => ({ id: oid, points, lockPenalty: pen ?? 0 })),
  lockable: true,
  locksAt: LOCK,
  ...extra,
});
const p = (userId: string, questionId: string, optionId: string, isLock = false, pickedAt = before(60)): ScoringPick => ({ userId, questionId, optionId, isLock, pickedAt });
const members = (...ids: string[]): Member[] => ids.map((userId) => ({ userId, joinedAt: '2026-01-01T00:00:00Z' }));
const byUser = (rows: ReturnType<typeof scoreCard>) => Object.fromEntries(rows.map((r) => [r.userId, r]));

describe('Bold Call', () => {
  it('everyone right → ×1', () => {
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: ['u1', 'u2', 'u3'].map((u) => p(u, 'q1', 'a')), members: members('u1', 'u2', 'u3') }));
    expect(r.u1.points).toBe(10);
  });

  it('half the group picked it → ×1.67', () => {
    const picks = [p('u1', 'q1', 'a'), p('u2', 'q1', 'a'), p('u3', 'q1', 'b'), p('u4', 'q1', 'b')];
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: picks, members: members('u1', 'u2', 'u3', 'u4') }));
    expect(r.u1.points).toBe(17);
    expect(r.u3.points).toBe(0);
  });

  it('the only correct caller in a group of 4+ → ×3', () => {
    const picks = [p('u1', 'q1', 'a'), p('u2', 'q1', 'b'), p('u3', 'q1', 'b'), p('u4', 'q1', 'b')];
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: picks, members: members('u1', 'u2', 'u3', 'u4') }));
    expect(r.u1.points).toBe(30);
    expect(r.u1.boldCorrect).toBe(1);
  });

  it('no sole-caller bonus in a group of 3', () => {
    const picks = [p('u1', 'q1', 'a'), p('u2', 'q1', 'b'), p('u3', 'q1', 'b')];
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: picks, members: members('u1', 'u2', 'u3') }));
    expect(r.u1.points).toBe(Math.round(10 * boldMultiplier(1 / 3, false))); // 1 of 3 → ×2.14
  });

  it('groups of 1–2 compare against everyone, so a solo group cannot farm the maximum', () => {
    const everyone = ['x1', 'x2', 'x3', 'x4'].map((u) => p(u, 'q1', 'a'));
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: [...everyone, p('solo', 'q1', 'a')], members: members('solo') }));
    expect(r.solo.points).toBe(10); // 5 of 5 picked it globally → ×1
    expect(Object.keys(r)).toEqual(['solo']); // only group members appear in a group league
  });

  it('global league uses the global share', () => {
    const picks = [p('u1', 'q1', 'a'), p('u2', 'q1', 'b'), p('u3', 'q1', 'b'), p('u4', 'q1', 'b')];
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: picks, members: null }));
    expect(r.u1.points).toBe(25); // 1 of 4 → ×2.5, no sole bonus in the global league
  });

  it('multiplier is capped at ×3', () => {
    expect(boldMultiplier(0, false)).toBe(3);
    expect(boldMultiplier(0, true)).toBe(3);
    expect(boldMultiplier(1, false)).toBe(1); // everyone picked it: face value
    expect(boldMultiplier(0.75, false)).toBe(1.25);
    expect(boldMultiplier(0.1, false)).toBe(3);
  });
});

describe('Lock', () => {
  it('right → double', () => {
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: ['u1', 'u2', 'u3'].map((u, i) => p(u, 'q1', 'a', i === 0)), members: members('u1', 'u2', 'u3') }));
    expect(r.u1.points).toBe(20);
    expect(r.u2.points).toBe(10);
  });

  it('wrong on a safe bet → loses that answer’s penalty', () => {
    const cash = q('cash', ['yes'], [['yes', 30, 5], ['no', 3, 25]]);
    const picks = [p('farmer', 'cash', 'no', true), p('brave', 'cash', 'yes', true), p('u3', 'cash', 'no')];
    const r = byUser(scoreCard({ questions: [cash], allPicks: picks, members: members('farmer', 'brave', 'u3') }));
    expect(r.farmer.points).toBe(-25); // locking the "safe" No and being wrong hurts
    expect(r.brave.points).toBeGreaterThan(60);
  });

  it('a wrong Lock on a normal pick costs nothing', () => {
    const r = byUser(scoreCard({ questions: [q('q1', ['a'], [['a', 10, 0], ['b', 10, 0]])], allPicks: [p('u1', 'q1', 'b', true)], members: null }));
    expect(r.u1.points).toBe(0);
  });

  it('a Lock on a voided question is refunded (0, not negative)', () => {
    const r = byUser(scoreCard({ questions: [q('q1', 'void')], allPicks: [p('u1', 'q1', 'a', true)], members: null }));
    expect(r.u1.points).toBe(0);
  });

  it('only one Lock per card counts — the earliest', () => {
    const picks = [p('u1', 'q1', 'a', true, before(90)), p('u1', 'q2', 'a', true, before(30))];
    const r = byUser(scoreCard({ questions: [q('q1', ['a']), q('q2', ['a'])], allPicks: picks, members: null }));
    expect(r.u1.points).toBe(20 + 10);
  });

  it('a Lock on a non-lockable question is ignored', () => {
    const r = byUser(scoreCard({ questions: [q('q1', ['b'], undefined, { lockable: false })], allPicks: [p('u1', 'q1', 'a', true)], members: null }));
    expect(r.u1.points).toBe(0);
  });
});

describe('integrity', () => {
  it('refuses to score an unresolved card', () => {
    expect(() => scoreCard({ questions: [{ ...q('q1', ['a']), status: 'open' as any }], allPicks: [], members: null })).toThrow(/not resolved/);
  });

  it('refuses an answer that is not one of the options', () => {
    expect(() => scoreCard({ questions: [q('q1', ['zzz'])], allPicks: [], members: null })).toThrow(/not one of its options/);
  });

  it('picks at or after the lock never count', () => {
    const r = scoreCard({ questions: [q('q1', ['a'])], allPicks: [p('late', 'q1', 'a', false, LOCK)], members: null });
    expect(r).toEqual([]);
  });

  it('latest pick before lock wins when a pick was changed', () => {
    const picks = [p('u1', 'q1', 'b', false, before(100)), p('u1', 'q1', 'a', false, before(10))];
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: picks, members: null }));
    expect(r.u1.correct).toBe(1);
  });

  it('multi-correct questions (ties) pay everyone who picked a leader', () => {
    const r = byUser(scoreCard({ questions: [q('q1', ['a', 'b'], [['a', 20], ['b', 20], ['c', 20]])], allPicks: [p('u1', 'q1', 'a'), p('u2', 'q1', 'b'), p('u3', 'q1', 'c')], members: null }));
    expect(r.u1.correct).toBe(1);
    expect(r.u2.correct).toBe(1);
    expect(r.u3.correct).toBe(0);
  });

  it('group share is frozen at the lock: members who left after, or joined after, are handled', () => {
    const m: Member[] = [
      { userId: 'u1', joinedAt: '2026-01-01T00:00:00Z' },
      { userId: 'u2', joinedAt: '2026-01-01T00:00:00Z', leftAt: '2027-02-02T00:00:00Z' }, // left after lock → counts
      { userId: 'u3', joinedAt: '2026-01-01T00:00:00Z' },
      { userId: 'late', joinedAt: '2027-02-01T00:00:00Z' }, // joined after lock → not in this card
    ];
    const picks = [p('u1', 'q1', 'a'), p('u2', 'q1', 'b'), p('u3', 'q1', 'b'), p('late', 'q1', 'b')];
    const r = byUser(scoreCard({ questions: [q('q1', ['a'])], allPicks: picks, members: m }));
    expect(r.late).toBeUndefined();
    expect(r.u1.points).toBe(Math.round(10 * boldMultiplier(1 / 3, false)));
  });

  it('scoring is deterministic: same input, same output', () => {
    const input = { questions: [q('q1', ['a']), q('q2', ['b'])], allPicks: [p('u1', 'q1', 'a', true), p('u2', 'q2', 'b'), p('u3', 'q1', 'b')], members: members('u1', 'u2', 'u3') };
    expect(scoreCard(input)).toEqual(scoreCard(input));
  });
});

describe('futures early-call bonus', () => {
  const opensAt = '2027-01-01T00:00:00.000Z';
  it('+50% at open, falling to +0% at lock', () => {
    const fq = { earlyBonus: true, opensAt, locksAt: LOCK };
    expect(earlyMultiplier(fq, opensAt)).toBeCloseTo(1.5);
    expect(earlyMultiplier(fq, LOCK)).toBeCloseTo(1);
    expect(earlyMultiplier({ ...fq, earlyBonus: false }, opensAt)).toBe(1);
  });

  it('applies to correct futures picks only', () => {
    const fq = q('f', ['a'], [['a', 25], ['b', 25]], { earlyBonus: true, opensAt });
    const r = byUser(scoreCard({ questions: [fq], allPicks: [p('early', 'f', 'a', false, opensAt), p('wrong', 'f', 'b', false, opensAt)], members: null }));
    expect(r.early.points).toBe(Math.round(25 * boldMultiplier(0.5, false) * 1.5)); // half picked it and earliest (×1.5)
    expect(r.wrong.points).toBe(0);
  });
});

describe('ranking and receipts', () => {
  it('ties: correct picks, then bold picks, then earliest', () => {
    const rows = rankScores([
      { userId: 'a', points: 10, correct: 1, boldCorrect: 0, firstPickAt: before(10) },
      { userId: 'b', points: 10, correct: 2, boldCorrect: 0, firstPickAt: before(10) },
      { userId: 'c', points: 10, correct: 2, boldCorrect: 1, firstPickAt: before(10) },
      { userId: 'd', points: 10, correct: 2, boldCorrect: 1, firstPickAt: before(50) },
    ]);
    expect(rows.map((r) => r.userId)).toEqual(['d', 'c', 'b', 'a']);
  });

  it('receipt is the correct pick fewest people made', () => {
    const picks = [p('u1', 'q1', 'a'), p('u1', 'q2', 'a'), p('u2', 'q1', 'a'), p('u2', 'q2', 'b'), p('u3', 'q1', 'a'), p('u3', 'q2', 'b')];
    const r = byUser(scoreCard({ questions: [q('q1', ['a']), q('q2', ['a'])], allPicks: picks, members: members('u1', 'u2', 'u3') }));
    expect(bestReceipt(r.u1)?.questionId).toBe('q2');
    expect(bestReceipt(r.u2)?.questionId).toBe('q1');
    expect(bestReceipt(undefined)).toBeNull();
  });
});

describe('rarity rewards (blinders)', () => {
  const lockQ = (penalty = 0) => q('q1', ['a'], [['a', 30], ['b', 3]]);
  it('a Lock is ×2 on a popular pick and up to ×3 on a rare one', () => {
    expect(lockMultiplier(0.8)).toBe(2);
    expect(lockMultiplier(0.25)).toBe(2.5);
    expect(lockMultiplier(0)).toBe(3);
  });
  it('the lone locked call of a cash-in is the biggest pick there is, but capped at ×5', () => {
    const crowd = ['u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u10'].map((u) => p(u, 'q1', 'b'));
    const r = byUser(scoreCard({ questions: [lockQ()], allPicks: [p('u1', 'q1', 'a', true), ...crowd], members: null }));
    expect(r.u1.points).toBe(150); // 30 × min(5, 3 × 3)
  });
  it('a long shot that lands roughly makes up for the ones that missed', () => {
    // four weeks of 25% calls: one lands at ×2.5 → about as much as four safe 75% calls at ×1.25 with three landing
    const longShot = 10 * boldMultiplier(0.25, false);
    const safe = 3 * 10 * boldMultiplier(0.75, false);
    expect(longShot / safe).toBeGreaterThan(0.6);
    expect(longShot).toBeLessThan(safe); // the safe pick is still the better bet on average
  });
});
