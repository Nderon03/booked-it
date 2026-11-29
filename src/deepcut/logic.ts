/** DEEP CUT — pure helpers (no React): name matching, rarity → animation size, share text. */

export type Person = { id: string; name: string; aliases: string[] };
export type Mine = { name: string; correct: boolean; points: number | null; share: number | null; provisional?: boolean } | null;
export type TodayQuestion = { slot: number; difficulty: 'easy' | 'medium' | 'hard'; category: string; prompt: string; pool: number; bonus: boolean; mine: Mine };
export type Today = { day: string; players: number; questions: TodayQuestion[] };
export type Top = { name: string; share: number; count: number }[];
export type SubmitResult = { correct: boolean; name: string | null; points: number; share: number | null; answered: number; provisional?: boolean; top: Top; pool: number; example: string | null };
export type Results = {
  day: string; final?: boolean; players: number; beaten: number; rank: number; total: number | null; streak: number;
  leaders: { name: string; total: number; me: boolean }[];
  questions: { slot: number; difficulty: string; prompt: string; bonus: boolean; pool: number; mine: Mine; top: Top | null; deepest: { name: string; count: number } | null; source: string }[];
};

/** Same rules as the server (deepcut_norm) and the bank builder. */
export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/^ ?the /, '')
    .trim();
}

/**
 * Type-ahead: everyone whose name (or a ring name) matches what's typed. Ordered by how well it
 * matches, then alphabetically — never by fame, so the list doesn't hint at the "obvious" answer.
 */
export function searchPeople(people: Person[], typed: string, limit = 6): Person[] {
  const t = norm(typed);
  if (t.length < 2) return [];
  const scored: [number, Person][] = [];
  for (const p of people) {
    let best = 0;
    for (const a of [norm(p.name), ...p.aliases]) {
      const s = a === t ? 4 : a.startsWith(t) ? 3 : a.split(' ').some((w) => w.startsWith(t)) ? 2 : t.length >= 3 && a.includes(t) ? 1 : 0;
      if (s > best) best = s;
    }
    if (best) scored.push([best, p]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).slice(0, limit).map((x) => x[1]);
}

/** The exact person a typed name means, if there's exactly one. */
export function exactPerson(people: Person[], typed: string): Person | null {
  const t = norm(typed);
  if (!t) return null;
  const hits = people.filter((p) => norm(p.name) === t || p.aliases.includes(t));
  return hits.length === 1 ? hits[0] : hits.find((p) => norm(p.name) === t) ?? null;
}

/** 0 (everyone said it) … 1 (nobody else did), from the points (10–100, doubled on the Deep Cut). */
export function rarity(points: number | null | undefined, bonus = false): number {
  if (!points) return 0;
  const base = bonus ? points / 2 : points;
  return Math.max(0, Math.min(1, (base - 10) / 90));
}

export function rarityLabel(r: number, correct: boolean): string {
  if (!correct) return 'Botched';
  if (r >= 0.9) return 'The deepest cut';
  if (r >= 0.7) return 'Deep cut';
  if (r >= 0.45) return 'Off the top rope';
  if (r >= 0.2) return 'Solid';
  return 'Chalk';
}

/**
 * How big the moment is. Rarer = taller ladder, more air, more flashes, and more of the crowd on
 * their feet. Tiers: 0 chalk · 1 solid · 2 off the top rope · 3 deep cut · 4 the deepest cut.
 */
export function splashPlan(r: number, correct: boolean) {
  const x = correct ? r : 0.15;
  const tier = !correct ? -1 : r >= 0.9 ? 4 : r >= 0.7 ? 3 : r >= 0.45 ? 2 : r >= 0.2 ? 1 : 0;
  return {
    tier,
    ladderRungs: 3 + Math.round(x * 4), // 3–7 rungs
    jump: Math.round(10 + x * 70), // extra air above the ladder, px
    flashes: correct ? Math.round(2 + x * 30) : 1,
    shake: correct ? 2 + Math.round(x * 8) : 0,
    cheerRows: tier < 1 ? 0 : tier === 1 ? 2 : tier === 2 ? 4 : 6, // rows of fans with arms up (front first)
    splinters: correct ? 3 + tier * 3 : 0,
    shockwave: tier >= 2,
    whiteout: tier >= 3 ? 0.75 : tier === 2 ? 0.3 : 0, // flash of light on impact
    spotlight: tier >= 3,
    slowmo: tier >= 3 ? 1.6 : 1, // the jump hangs in the air
    signs: tier >= 3,
    confetti: tier === 4 ? 36 : 0,
  };
}

export const share = (s: number | null | undefined) => (s == null ? '' : s < 0.01 ? '<1%' : `${Math.round(s * 100)}%`);

/** Spoiler-free result to paste in a group chat. */
export function shareText(r: Pick<Results, 'day' | 'total' | 'questions' | 'beaten' | 'players'>, url: string): string {
  const blocks = r.questions
    .map((q) => (!q.mine ? '⬛' : !q.mine.correct ? '🟥' : rarity(q.mine.points, q.bonus) >= 0.7 ? '🟪' : rarity(q.mine.points, q.bonus) >= 0.3 ? '🟩' : '🟨'))
    .join('');
  const day = new Date(r.day + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const beat = r.players > 1 ? ` · beat ${Math.round((r.beaten / (r.players - 1)) * 100)}% of players` : '';
  return `DEEP CUT ${day}\n${blocks}\n${r.total ?? 0} pts${beat}\n${url}`;
}

export const DIFFICULTY_LABEL: Record<string, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
