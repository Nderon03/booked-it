/**
 * "You unlocked…": what's new on your card since the last time you looked. Compares a snapshot
 * (level, best PLE tier, titles earned) with now. Pure; see __tests__/unlocks.test.ts.
 */
import { occasion } from './occasions';
import { ARTS, EFFECTS, EMBLEMS, GEAR_COLORS, PATTERNS, TITLES } from './cosmetics';

/** the frame round your card: [level it arrives, name] (drawn by components/TierFrame) */
export const FRAMES: [number, string][] = [[3, 'Bronze'], [5, 'Silver'], [7, 'Gold'], [9, 'Platinum'], [10, 'Diamond']];

export interface Snapshot {
  level: number; eventTier: number; titles: string[];
  /** limited occasions played (lib/occasions); missing on older snapshots */
  occasions?: string[];
}
export interface Unlock { kind: 'colours' | 'emblem' | 'art' | 'arena' | 'effect' | 'title' | 'frame'; key: string; name: string }
export interface UnlockNews {
  /** your level when you last looked */
  from: number;
  levelUp: boolean; eventUp: boolean;
  /** a real occasion you just played, with its limited items */
  occasion?: string;
  items: Unlock[];
}

const between = (x: { unlock: number; event?: number }, a: Snapshot, b: Snapshot) =>
  x.event !== undefined ? x.event > a.eventTier && x.event <= b.eventTier : x.unlock > a.level && x.unlock <= b.level;

export function unlockNews(before: Snapshot, now: Snapshot): UnlockNews | null {
  const items: Unlock[] = [
    ...GEAR_COLORS.filter((x) => between(x, before, now)).map((x) => ({ kind: 'colours' as const, key: x.key, name: `${x.name} colours` })),
    ...EMBLEMS.filter((x) => between(x, before, now)).map((x) => ({ kind: 'emblem' as const, key: x.key, name: `${x.name} emblem` })),
    ...ARTS.filter((x) => between(x, before, now)).map((x) => ({ kind: 'art' as const, key: x.key, name: `${x.name} art` })),
    ...FRAMES.filter(([at]) => at > before.level && at <= now.level).map(([at, name]) => ({ kind: 'frame' as const, key: String(at), name: `${name} frame` })),
    ...PATTERNS.filter((x) => between(x, before, now)).map((x) => ({ kind: 'arena' as const, key: x.key, name: `${x.name} arena` })),
    ...EFFECTS.filter((x) => between(x, before, now)).map((x) => ({ kind: 'effect' as const, key: x.key, name: `${x.name} effect` })),
    ...TITLES.filter((t) => now.titles.includes(t.key) && !before.titles.includes(t.key)).map((t) => ({ kind: 'title' as const, key: t.key, name: `“${t.name}” title` })),
  ];
  // limited items: from occasions you've just played (an old snapshot without any takes note first)
  const fresh = before.occasions ? (now.occasions ?? []).filter((o) => !before.occasions!.includes(o)) : [];
  const ltd = (list: { key: string; name: string; occasion?: string }[], kind: 'colours' | 'arena' | 'effect', what: string) =>
    list.filter((x) => x.occasion && fresh.includes(x.occasion)).map((x) => ({ kind, key: x.key, name: `${x.name} ${what} (limited)` }));
  items.unshift(...ltd(GEAR_COLORS, 'colours', 'colours'), ...ltd(PATTERNS, 'arena', 'arena'), ...ltd(EFFECTS, 'effect', 'effect'));
  const levelUp = now.level > before.level;
  const eventUp = now.eventTier > before.eventTier;
  if (!levelUp && !eventUp && !items.length) return null;
  return { from: before.level, levelUp, eventUp, occasion: occasion(fresh[fresh.length - 1])?.name, items };
}

/** The most eye-catching new things, to show on your card in the reveal. */
export function showcaseChoice(items: Unlock[]): Record<string, string> {
  const field: Record<Exclude<Unlock['kind'], 'frame'>, string> = { effect: 'card_effect', arena: 'card_pattern', art: 'card_art', colours: 'card_color', emblem: 'card_emblem', title: 'card_title' };
  const out: Record<string, string> = {};
  for (const k of ['effect', 'arena', 'art', 'colours', 'emblem', 'title'] as const) {
    const it = items.find((i) => i.kind === k);
    if (it) out[field[k]] = it.key;
  }
  return out;
}
