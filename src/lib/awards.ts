/**
 * A group's season, in awards: worked out from the group's score rows for the season's shows.
 * Ties share. An award nobody earned (no Locks landed all season…) is left out. The Champion and
 * the Wooden Spoon follow the table, so they always agree with it. Pure; see __tests__/awards.test.ts.
 */
import type { ScoreRow } from './types';

export interface Award { key: string; title: string; icon: string; blurb: string; winners: string[]; value: string }

export function seasonAwards(rows: ScoreRow[], table?: Map<string, number>): Award[] {
  const by = new Map<string, ScoreRow[]>();
  for (const r of rows) by.set(r.user_id, [...(by.get(r.user_id) ?? []), r]);
  const players = [...by.entries()].map(([user, rs]) => {
    const picks = rs.flatMap((r) => r.breakdown.filter((b) => !b.void));
    return {
      user,
      points: table?.get(user) ?? rs.reduce((n, r) => n + r.points, 0),
      shows: rs.length,
      locks: picks.filter((b) => b.isLock && b.correct).length,
      bold: rs.reduce((n, r) => n + r.bold_correct, 0),
      perfect: rs.filter((r) => { const live = r.breakdown.filter((b) => !b.void); return live.length >= 3 && live.every((b) => b.correct); }).length,
      hit: picks.length ? picks.filter((b) => b.correct).length / picks.length : 0,
      best: Math.max(0, ...rs.map((r) => r.points)),
    };
  });
  if (!players.length) return [];
  const most = Math.max(...players.map((p) => p.shows));
  const regulars = players.filter((p) => p.shows * 2 >= most);
  type P = (typeof players)[number];
  const top = (list: P[], score: (p: P) => number, lowest = false) => {
    if (!list.length) return { winners: [] as string[], value: 0 };
    const v = lowest ? Math.min(...list.map(score)) : Math.max(...list.map(score));
    return { winners: list.filter((p) => score(p) === v).map((p) => p.user), value: v };
  };
  const out: Award[] = [];
  const add = (key: string, title: string, icon: string, blurb: string, r: { winners: string[]; value: number }, value: string, needsValue = true) => {
    if (!r.winners.length || (needsValue && r.value <= 0)) return;
    out.push({ key, title, icon, blurb, winners: r.winners, value });
  };
  const champ = top(players, (p) => p.points);
  add('champion', 'Champion', 'trophy', 'Most points all season', champ, `${champ.value} pts`, false);
  const lock = top(players, (p) => p.locks);
  add('lock', 'Lock Master', 'lock-closed', 'Most Locks that landed', lock, `${lock.value} Locks`);
  const bold = top(players, (p) => p.bold);
  add('bold', 'Called It', 'flash', 'Most bold calls that came off', bold, `${bold.value} bold calls`);
  const perfect = top(players, (p) => p.perfect);
  add('perfect', 'Clean Sweep', 'sparkles', 'Most cards with every pick right', perfect, `${perfect.value} perfect`);
  const night = top(players, (p) => p.best);
  add('night', 'Main Event Night', 'star', 'Biggest single show', night, `${night.value} pts`);
  const sharp = top(regulars, (p) => Math.round(p.hit * 100));
  add('sharp', 'Sharpshooter', 'analytics', 'Best hit rate (half the shows or more)', sharp, `${sharp.value}% right`);
  if (regulars.length >= 3) {
    const spoon = top(regulars.filter((p) => !champ.winners.includes(p.user)), (p) => p.points, true);
    add('spoon', 'Wooden Spoon', 'restaurant', 'Fewest points among the regulars', spoon, `${spoon.value} pts`, false);
  }
  return out;
}
