import { rivalries, rivalryLine, weeklyStreak, weekIndex, headToHead, opponentFor, pairings, showWeek, blinderOfTheWeek } from '../engagement';
import type { ScoreRow } from '../types';

const row = (show: string, user: string, points = 10, group: string | null = null): ScoreRow => ({ show_id: show, group_id: group, user_id: user, points, correct: 1, bold_correct: 0, first_pick_at: '2026-01-01T00:00:00Z', breakdown: [] });
// Mondays (Raw nights) a week apart, plus a Friday
const shows = [
  { id: 'w1', starts_at: '2026-11-02T01:00:00Z' },
  { id: 'w2', starts_at: '2026-11-10T01:00:00Z' },
  { id: 'w2b', starts_at: '2026-11-14T01:00:00Z' },
  { id: 'w3', starts_at: '2026-11-17T01:00:00Z' },
  { id: 'w5', starts_at: '2026-12-01T01:00:00Z' },
];

describe('weekly streak', () => {
  it('counts weeks in a row; two shows in one week count once', () => {
    const rows = ['w1', 'w2', 'w2b', 'w3'].map((s) => row(s, 'me'));
    expect(weeklyStreak('me', rows, shows, new Date('2026-11-20T12:00:00Z'))).toEqual({ current: 3, best: 3, playedThisWeek: true });
  });
  it('still alive the week after (you have until the end of this week); broken after a missed week', () => {
    const rows = ['w1', 'w2', 'w3'].map((s) => row(s, 'me'));
    expect(weeklyStreak('me', rows, shows, new Date('2026-11-25T12:00:00Z'))).toMatchObject({ current: 3, playedThisWeek: false });
    expect(weeklyStreak('me', rows, shows, new Date('2026-12-02T12:00:00Z'))).toMatchObject({ current: 0, best: 3 });
  });
  it('group rows and other players never count', () => {
    expect(weeklyStreak('me', [row('w1', 'me', 10, 'g'), row('w1', 'you')], shows, new Date('2026-11-03T00:00:00Z')).current).toBe(0);
  });
  it('weeks start on Monday', () => {
    expect(weekIndex('2026-11-30T10:00:00Z')).toBe(weekIndex('2026-12-06T23:00:00Z'));
    expect(weekIndex('2026-11-29T23:00:00Z')).toBe(weekIndex('2026-11-30T10:00:00Z') - 1);
  });
});

describe('rivalries', () => {
  const g = [row('a', 'me', 50, 'g'), row('a', 'mike', 20, 'g'), row('b', 'me', 10, 'g'), row('b', 'mike', 30, 'g'), row('c', 'me', 40, 'g'), row('c', 'mike', 5, 'g'), row('c', 'sasha', 40, 'g'), row('d', 'mike', 99, 'g')];
  it('head-to-head only on shows you both played', () => {
    const r = Object.fromEntries(rivalries('me', g).map((x) => [x.userId, x]));
    expect(r.mike).toMatchObject({ wins: 2, losses: 1, draws: 0 });
    expect(r.sasha).toMatchObject({ wins: 0, losses: 0, draws: 1 });
  });
  it('reads like a feud', () => {
    expect(rivalryLine({ userId: 'm', wins: 2, losses: 1, draws: 0 }, 'Mike')).toBe('You lead Mike 2–1');
    expect(rivalryLine({ userId: 'm', wins: 0, losses: 3, draws: 0 }, 'Mike')).toBe('Mike leads you 3–0');
    expect(rivalryLine({ userId: 'm', wins: 1, losses: 1, draws: 2 }, 'Mike')).toBe('All square with Mike 1–1');
  });
});

describe('weekly head-to-head', () => {
  const ids = ['a', 'b', 'c', 'd'];
  it('pairs everyone each week and rotates so you meet everybody', () => {
    const seen = new Set<string>();
    for (let w = 0; w < 3; w++) {
      const p = pairings(ids, w);
      expect(p.flat().sort()).toEqual(ids);
      seen.add(opponentFor('a', ids, w)!);
    }
    expect([...seen].sort()).toEqual(['b', 'c', 'd']);
    expect(pairings(['x', 'y', 'z'], 5).some(([, b]) => b === null)).toBe(true); // odd: one sits out
    expect(opponentFor('a', ['b', 'a', 'd', 'c'], 7)).toBe(opponentFor('a', ids, 7)); // order doesn't matter
  });
  it('scores this week from group results and keeps a record of past weeks', () => {
    const shows = [
      { id: 'old', starts_at: '2026-11-17T01:00:00Z' }, // Raw, Mon 16 Nov ET
      { id: 'now', starts_at: '2026-12-01T01:00:00Z' }, // Raw, Mon 30 Nov ET
    ];
    const now = new Date('2026-12-02T12:00:00Z');
    const oldWeek = showWeek(shows[0].starts_at);
    const oppOld = opponentFor('a', ids, oldWeek)!;
    const oppNow = opponentFor('a', ids, showWeek(now.toISOString()))!;
    const rows = [
      { show_id: 'old', group_id: 'g', user_id: 'a', points: 40, correct: 3, bold_correct: 0, first_pick_at: '', breakdown: [] },
      { show_id: 'old', group_id: 'g', user_id: oppOld, points: 20, correct: 1, bold_correct: 0, first_pick_at: '', breakdown: [] },
      { show_id: 'now', group_id: 'g', user_id: 'a', points: 12, correct: 1, bold_correct: 0, first_pick_at: '', breakdown: [] },
      { show_id: 'now', group_id: 'g', user_id: oppNow, points: 30, correct: 2, bold_correct: 0, first_pick_at: '', breakdown: [] },
    ];
    const h = headToHead('a', ids, rows, shows, now);
    expect(h).toMatchObject({ opponent: oppNow, me: 12, them: 30, record: { wins: 1, losses: 0, draws: 0 } });
  });
  it('a Sunday-night PLE stays in its own week', () => {
    expect(showWeek('2026-11-30T00:30:00Z')).toBe(showWeek('2026-11-27T01:00:00Z')); // Sun 7:30pm ET with Fri SmackDown
  });
});

describe('Blinder of the Week', () => {
  const now = new Date('2026-12-02T12:00:00Z');
  const shows = [
    { id: 'raw', starts_at: '2026-12-01T01:00:00Z', status: 'settled' as const },
    { id: 'old', starts_at: '2026-11-01T01:00:00Z', status: 'settled' as const },
  ];
  const r = (show: string, user: string, share: number, correct = true) => ({ show_id: show, group_id: null, user_id: user, points: 10, correct: 1, bold_correct: 0, first_pick_at: '', breakdown: [{ questionId: 'q', optionId: 'o', correct, isLock: false, void: false, share, points: 30 }] });
  it('is the rarest correct call this week', () => {
    expect(blinderOfTheWeek([r('raw', 'a', 0.2), r('raw', 'b', 0.05), r('raw', 'c', 0.01, false), r('old', 'd', 0.01)], shows, new Set(), now)).toMatchObject({ userId: 'b', share: 0.05 });
  });
  it('needs a real long shot, and never spoils a hidden show', () => {
    expect(blinderOfTheWeek([r('raw', 'a', 0.6)], shows, new Set(), now)).toBeNull();
    expect(blinderOfTheWeek([r('raw', 'b', 0.05)], shows, new Set(['raw']), now)).toBeNull();
  });
});
