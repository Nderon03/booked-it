/** The pure half of reactions (see reactions.ts): the emoji set and the tally. */
export const EMOJI = ['🔥', '😂', '🤡', '🧠', '😱', '🐐'] as const;
export type Emoji = (typeof EMOJI)[number];
export interface Reaction { owner: string; target: string; author: string; emoji: Emoji }

/** Counts for one pick (most first, then in EMOJI order), plus the viewer's own reaction. */
export function tally(list: Reaction[], owner: string, target: string, me: string | null): { counts: [Emoji, number][]; mine: Emoji | null; total: number } {
  const here = list.filter((r) => r.owner === owner && r.target === target);
  const n = new Map<Emoji, number>();
  for (const r of here) n.set(r.emoji, (n.get(r.emoji) ?? 0) + 1);
  const counts = EMOJI.filter((e) => n.has(e)).map((e) => [e, n.get(e)!] as [Emoji, number]).sort((a, b) => b[1] - a[1]);
  return { counts, mine: here.find((r) => r.author === me)?.emoji ?? null, total: here.length };
}

/** Apply one reaction locally (null removes it), so a tap shows straight away. */
export function applyReaction(list: Reaction[], r: { owner: string; target: string; author: string; emoji: Emoji | null }): Reaction[] {
  const rest = list.filter((x) => !(x.owner === r.owner && x.target === r.target && x.author === r.author));
  return r.emoji ? [...rest, { ...r, emoji: r.emoji }] : rest;
}
