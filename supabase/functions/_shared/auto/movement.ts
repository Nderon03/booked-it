/**
 * Results pushes: where a round moved you in your groups. Season totals before and after the
 * round, per group; the most newsworthy move is the one that goes in the push (a climb, then
 * the top spot, then your best place). Ties share a place. Pure; see __tests__/movement.test.ts.
 */
export interface GroupTotals { id: string; name: string; before: Map<string, number>; after: Map<string, number> }
export interface Move { group: string; from: number | null; to: number; size: number }

/** 1 + how many have more points (ties share); null if not in the table. */
export function rankOf(totals: Map<string, number>, user: string): number | null {
  const mine = totals.get(user);
  if (mine === undefined) return null;
  let above = 0;
  for (const v of totals.values()) if (v > mine) above++;
  return above + 1;
}

/** The move worth telling `user` about, across their groups (2+ players only). */
export function bestMove(user: string, groups: GroupTotals[]): Move | null {
  const moves: (Move & { climb: number })[] = [];
  for (const g of groups) {
    if (g.after.size < 2) continue;
    const to = rankOf(g.after, user);
    if (to === null) continue;
    const from = rankOf(g.before, user);
    moves.push({ group: g.name, from, to, size: g.after.size, climb: from === null ? 0 : from - to });
  }
  if (!moves.length) return null;
  moves.sort((a, b) => b.climb - a.climb || (a.to === 1 ? -1 : 0) - (b.to === 1 ? -1 : 0) || a.to - b.to || b.size - a.size);
  const { climb: _c, ...m } = moves[0];
  return m;
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${s}`;
}

/** "You're up to 2nd in Sunday League." and friends. */
export function moveLine(m: Move | null): string {
  if (!m) return '';
  const where = m.group;
  if (m.from !== null && m.to < m.from) return m.to === 1 ? `You’re top of ${where} now.` : `You’re up to ${ordinal(m.to)} in ${where}.`;
  if (m.from !== null && m.to > m.from) return `You’ve dropped to ${ordinal(m.to)} in ${where}.`;
  if (m.to === 1) return m.from === 1 ? `Still top of ${where}.` : `You’re top of ${where}.`;
  return `You’re ${ordinal(m.to)} in ${where}.`;
}

/** Add one round's points to the totals before it. */
export function withRound(before: Map<string, number>, round: Map<string, number>): Map<string, number> {
  const after = new Map(before);
  for (const [u, p] of round) after.set(u, (after.get(u) ?? 0) + p);
  return after;
}
