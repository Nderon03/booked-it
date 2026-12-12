/**
 * Putting the card in order.
 *  - announcedOrder: before the show, matches follow the order the source lists them.
 *  - runningOrder: once results pages report the show, the order the matches actually happened
 *    (where each match is first mentioned in the report).
 * Pure functions; see __tests__/order.test.ts.
 */
export interface OrderMatch { key: string; sort: number; sourceUrl?: string | null; name?: string | null; sides: { label: string; names: string[] }[] }

/** New sort numbers (1, 2, 3…): matches from the source in its order, then any others as they were. */
export function announcedOrder(card: OrderMatch[], sourceOrder: string[]): Map<string, number> {
  const pos = new Map(sourceOrder.map((u, i) => [u, i]));
  const ranked = [...card].sort((a, b) => {
    const pa = a.sourceUrl != null && pos.has(a.sourceUrl) ? pos.get(a.sourceUrl)! : Infinity;
    const pb = b.sourceUrl != null && pos.has(b.sourceUrl) ? pos.get(b.sourceUrl)! : Infinity;
    return pa - pb || a.sort - b.sort;
  });
  return new Map(ranked.map((m, i) => [m.key, i + 1]));
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, "'");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where a match first comes up in the report: the first sentence naming someone from two different sides (or the match's own name). */
function firstMention(text: string, m: OrderMatch): number {
  const t = norm(text);
  const has = (sentence: string, n: string) => new RegExp(`\\b${esc(norm(n))}\\b`).test(sentence);
  let offset = 0;
  for (const sentence of t.split(/(?<=[.!?])\s+|\n+/)) {
    const here = offset;
    offset += sentence.length + 1;
    if (m.name && m.sides.length > 2 && sentence.includes(norm(m.name))) return here;
    const sides = m.sides.filter((sd) => [sd.label, ...sd.names].some((n) => has(sentence, n))).length;
    if (sides >= 2) return here;
  }
  return Infinity;
}

/**
 * The running order from a results report, or null if it can't tell (fewer than two matches, or
 * under half the card, found). Unfound matches keep their place after the found ones.
 */
export function runningOrder(text: string, card: OrderMatch[]): Map<string, number> | null {
  if (card.length < 2) return null;
  const at = new Map(card.map((m) => [m.key, firstMention(text, m)]));
  const found = card.filter((m) => at.get(m.key)! < Infinity);
  if (found.length < 2 || found.length < card.length / 2) return null;
  const ranked = [...card].sort((a, b) => at.get(a.key)! - at.get(b.key)! || a.sort - b.sort);
  return new Map(ranked.map((m, i) => [m.key, i + 1]));
}
