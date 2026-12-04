/**
 * Limited cosmetics: earned only by playing a particular real show (WrestleMania). Miss it and
 * you wait a year. Worked out from global score rows like PLE tiers, so they can't be faked.
 * Pure; see __tests__/occasions.test.ts.
 */
export interface Occasion { key: string; name: string; how: string; show: RegExp }
export const OCCASIONS: Occasion[] = [
  { key: 'occ_mania', name: 'WrestleMania', how: 'playing WrestleMania', show: /wrestlemania/i },
];
export const occasion = (key: string | undefined) => OCCASIONS.find((o) => o.key === key);

/** the occasions someone played, shaped like badges so cosmetics can check them the same way */
export function occasionsFor(userId: string, rows: { show_id: string; user_id: string; group_id: string | null }[], shows: { id: string; title: string }[]): { key: string; tier: number }[] {
  const played = new Set(rows.filter((r) => r.user_id === userId && r.group_id === null).map((r) => r.show_id));
  const titles = shows.filter((s) => played.has(s.id)).map((s) => s.title);
  return OCCASIONS.filter((o) => titles.some((t) => o.show.test(t))).map((o) => ({ key: o.key, tier: 4 }));
}
