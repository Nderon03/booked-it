import { settleShow, type SettleInput, type SettleQuestion, type SettleOption } from '../settle.ts';
import { showQuestions } from '../templates.ts';
import type { ResultReport } from '../consensus.ts';

const LOCK = '2027-01-31T23:00:00.000Z';
const ENDS = '2027-02-01T03:00:00.000Z';
const AFTER = new Date('2027-02-01T05:00:00.000Z');

/** A small PLE card: two title matches → title-change count + any-DQ are derived. */
function build() {
  const defs = showQuestions({
    kind: 'ple',
    matches: [
      { key: 'a', stipulation: 'standard', isTitleMatch: true, sides: [{ label: 'A1', names: ['A1'] }, { label: 'A2', names: ['A2'] }] },
      { key: 'b', stipulation: 'standard', isTitleMatch: true, sides: [{ label: 'B1', names: ['B1'] }, { label: 'B2', names: ['B2'] }] },
    ],
  });
  const questions: SettleQuestion[] = defs.map((d) => ({ id: d.key, key: d.key, lockable: d.lockable, adminConfirmOnly: d.adminConfirmOnly, multiCorrect: !!d.multiCorrect, earlyBonus: !!d.earlyBonus, derived: d.derived ?? null, mirrorOf: null, status: 'open' }));
  const options: SettleOption[] = defs.flatMap((d) => d.options.map((o) => ({ id: `${d.key}/${o.key}`, questionId: d.key, key: o.key, label: o.label, points: o.points, lockPenalty: o.lockPenalty, isCatchAll: !!o.isCatchAll })));
  return { questions, options };
}
const both = (qid: string, optKey: string): ResultReport[] => ['s1', 's2'].map((source) => ({ questionId: qid, source, answer: [`${qid}/${optKey}`], createdAt: ENDS }));

function input(reports: ResultReport[], extra: Partial<SettleInput> = {}): SettleInput {
  const { questions, options } = build();
  return {
    show: { id: 'show', locksAt: LOCK, opensAt: null, endsAt: ENDS },
    questions,
    options,
    reports,
    mirrored: new Map(),
    picks: [
      { userId: 'u1', questionId: 'a:winner', optionId: 'a:winner/a2', isLock: true, pickedAt: '2027-01-30T00:00:00Z' },
      { userId: 'u2', questionId: 'a:winner', optionId: 'a:winner/a1', isLock: false, pickedAt: '2027-01-30T00:00:00Z' },
    ],
    groups: [{ groupId: 'g1', members: [{ userId: 'u1', joinedAt: '2026-01-01T00:00:00Z' }, { userId: 'u2', joinedAt: '2026-01-01T00:00:00Z' }] }],
    now: AFTER,
    ...extra,
  };
}

const fullReports = [
  ...both('a:winner', 'a2'), ...both('a:finish', 'pinfall'), ...both('a:title_change', 'yes'),
  ...both('b:winner', 'b1'), ...both('b:finish', 'dq'), ...both('b:title_change', 'no'),
];

describe('settling a show', () => {
  it('settles everything, derives the show questions and scores global + group leagues', () => {
    const out = settleShow(input(fullReports));
    expect(out.complete).toBe(true);
    const byKey = Object.fromEntries(out.outcomes.map((o) => [o.key, o]));
    expect(byKey['show:title_changes_count'].correctOptionIds).toEqual(['show:title_changes_count/1']);
    expect(byKey['show:any_dq'].correctOptionIds).toEqual(['show:any_dq/yes']);
    expect(out.scores.filter((s) => s.groupId === null)).toHaveLength(2);
    expect(out.scores.filter((s) => s.groupId === 'g1')).toHaveLength(2);
    const u1 = out.scores.find((s) => s.groupId === null && s.userId === 'u1')!;
    expect(u1.points).toBeGreaterThan(0); // locked the upset and was right
  });

  it('12 hours after the show, anything still unclear is voided and the results go out', () => {
    const partial = fullReports.filter((r) => r.questionId !== 'b:finish');
    expect(settleShow(input(partial, { now: new Date(Date.parse(ENDS) + 11 * 3600_000) })).complete).toBe(false);
    const out = settleShow(input(partial, { now: new Date(Date.parse(ENDS) + 12 * 3600_000) }));
    expect(out.complete).toBe(true);
    const finish = out.outcomes.find((o) => o.key === 'b:finish')!;
    expect(finish.state).toBe('void');
    expect(finish.reason).toMatch(/No clear result/);
    // nothing is left waiting for a person
    expect(out.outcomes.every((o) => o.state === 'settled' || o.state === 'void')).toBe(true);
  });

  it('publishes nothing while any question is waiting', () => {
    const lone = fullReports.filter((r) => !(r.questionId === 'b:finish' && r.source === 's2'));
    const out = settleShow(input(lone, { now: new Date('2027-02-01T03:20:00Z') }));
    expect(out.complete).toBe(false);
    expect(out.scores).toEqual([]);
    expect(out.outcomes.find((o) => o.key === 'b:finish')?.state).toBe('waiting');
    expect(out.outcomes.find((o) => o.key === 'show:any_dq')?.state).toBe('waiting');
  });

  it('a lone clear source counts once the 2-hour grace window has passed', () => {
    const lone = fullReports.filter((r) => !(r.questionId === 'b:finish' && r.source === 's2'));
    expect(settleShow(input(lone, { now: AFTER })).complete).toBe(true);
  });

  it('holds results during the cool-down unless forced', () => {
    expect(settleShow(input(fullReports, { now: new Date('2027-02-01T03:10:00Z') })).blocked).toMatch(/Cooling/);
    expect(settleShow(input(fullReports, { now: new Date('2027-02-01T03:10:00Z'), force: true })).complete).toBe(true);
  });

  it('an admin correction rescores from scratch', () => {
    const corrected = [...fullReports, { questionId: 'a:winner', source: 'admin', answer: ['a:winner/a1'], isAdmin: true, createdAt: '2027-02-02T00:00:00Z' }];
    const out = settleShow(input(corrected));
    const u1 = out.scores.find((s) => s.groupId === null && s.userId === 'u1')!;
    expect(u1.points).toBe(0); // the Lock was on A2, now wrong — a normal pick, so nothing lost
  });

  it('questions voided by a card change stay void', () => {
    const i = input(fullReports);
    i.questions = i.questions.map((q) => (q.key === 'a:winner' ? { ...q, status: 'void', voidReason: 'Opponent replaced after lock' } : q));
    const out = settleShow(i);
    expect(out.outcomes.find((o) => o.key === 'a:winner')?.state).toBe('void');
    expect(out.scores.find((s) => s.groupId === null && s.userId === 'u1')?.points).toBe(0); // Lock refunded
  });

  it('a lone site with nobody disagreeing stands after 30 minutes', () => {
    const lone = fullReports.filter((r) => !(r.questionId === 'b:finish' && r.source === 's2'));
    expect(settleShow(input(lone, { now: new Date('2027-02-01T03:29:00Z') })).complete).toBe(false);
    expect(settleShow(input(lone, { now: new Date('2027-02-01T03:31:00Z') })).complete).toBe(true);
  });

  it('results go out soon after the last match, not at the scheduled end', () => {
    const START = '2027-01-31T23:00:00.000Z';
    const LATE_END = '2027-02-01T05:00:00.000Z'; // scheduled 6h, show really ended ~02:00
    const at = (r: ResultReport[]) => r.map((x) => ({ ...x, createdAt: '2027-02-01T02:00:00.000Z' }));
    const show = { id: 'show', locksAt: LOCK, opensAt: null, endsAt: LATE_END, startsAt: START };
    // 02:15: still in the 20-minute cool-down after the last winner came in
    expect(settleShow(input(at(fullReports), { show, now: new Date('2027-02-01T02:15:00Z') })).complete).toBe(false);
    // 02:25: out, three and a half hours before the scheduled end
    expect(settleShow(input(at(fullReports), { show, now: new Date('2027-02-01T02:25:00Z') })).complete).toBe(true);
    // a match winner still missing: waits as before
    const noB = at(fullReports).filter((r) => r.questionId !== 'b:winner');
    expect(settleShow(input(noB, { show, now: new Date('2027-02-01T02:25:00Z') })).complete).toBe(false);
  });

  it('never calls the show over within 2 hours of the bell (late cash-ins)', () => {
    const START = '2027-02-01T01:00:00.000Z';
    const show = { id: 'show', locksAt: LOCK, opensAt: null, endsAt: '2027-02-01T05:00:00.000Z', startsAt: START };
    const at = fullReports.map((x) => ({ ...x, createdAt: '2027-02-01T02:00:00.000Z' }));
    expect(settleShow(input(at, { show, now: new Date('2027-02-01T02:30:00Z') })).complete).toBe(false);
    expect(settleShow(input(at, { show, now: new Date('2027-02-01T03:21:00Z') })).complete).toBe(true);
  });
});
