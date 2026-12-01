/**
 * Player card customisation: ring-gear colours, an emblem, a catchphrase and the wrestler you're
 * a fan of, plus up to three badges to show off. The best colours and emblems unlock as you climb
 * the ladder — that's the flex.
 *
 * Unlocks are checked when a card is SHOWN, from the owner's level (worked out from confirmed
 * scores, like badges): choose something you haven't unlocked and everyone simply sees the
 * default. So it can't be faked through the API. Pure; see __tests__/cosmetics.test.ts.
 */
import type { Badge } from './progress';

export interface GearColor { key: string; name: string; colors: [string, string]; accent: string; light?: boolean; unlock: number }
export interface Emblem { key: string; name: string; icon: string; unlock: number }

/** unlock = the ladder level (1–10) that opens it */
export const GEAR_COLORS: GearColor[] = [
  { key: 'black', name: 'Classic Black', colors: ['#2A2B33', '#0C0C10'], accent: '#C7CBD3', unlock: 1 },
  { key: 'red', name: 'Belt Red', colors: ['#E5483F', '#4E0F0B'], accent: '#FFFFFF', unlock: 1 },
  { key: 'blue', name: 'Blue Brand', colors: ['#4D86F7', '#0D1D4F'], accent: '#BFD4FF', unlock: 2 },
  { key: 'green', name: 'Toxic Green', colors: ['#3FD07A', '#08321A'], accent: '#14151B', unlock: 3 },
  { key: 'pink', name: 'Hot Pink', colors: ['#FF5FA8', '#4C0A2B'], accent: '#FFFFFF', unlock: 4 },
  { key: 'purple', name: 'Purple Reign', colors: ['#A88BFA', '#24124F'], accent: '#F2C14E', unlock: 5 },
  { key: 'orange', name: 'Sunset Flip', colors: ['#FF8A3D', '#5A1E02'], accent: '#14151B', light: true, unlock: 6 },
  { key: 'silver', name: 'Chrome', colors: ['#DADDE4', '#4A4E59'], accent: '#E5483F', light: true, unlock: 7 },
  { key: 'gold', name: 'Gold Standard', colors: ['#F2C14E', '#5C410A'], accent: '#14151B', light: true, unlock: 8 },
  { key: 'hof', name: 'Hall of Fame', colors: ['#F4EEE3', '#2B2216'], accent: '#F2C14E', light: true, unlock: 10 },
];

/** Ionicons names */
export const EMBLEMS: Emblem[] = [
  { key: 'star', name: 'Star', icon: 'star', unlock: 1 },
  { key: 'flame', name: 'Flame', icon: 'flame', unlock: 1 },
  { key: 'flash', name: 'Lightning', icon: 'flash', unlock: 2 },
  { key: 'shield', name: 'Shield', icon: 'shield', unlock: 3 },
  { key: 'skull', name: 'Skull', icon: 'skull', unlock: 4 },
  { key: 'paw', name: 'Beast', icon: 'paw', unlock: 5 },
  { key: 'rocket', name: 'High Flyer', icon: 'rocket', unlock: 6 },
  { key: 'diamond', name: 'Diamond', icon: 'diamond', unlock: 7 },
  { key: 'trophy', name: 'Trophy', icon: 'trophy', unlock: 9 },
];

export const CATCHPHRASE_MAX = 40;
export const FAV_MAX = 30;
export const SHOWCASE_MAX = 3;
/** Badges that can't be checked for someone else (group results are private), so they can't be shown off. */
export const NOT_SHOWABLE = new Set(['head-to-head']);

/** The card's frame gets better every two levels. */
export const FRAME_COLOR = ['#3A3C48', '#3A3C48', '#D2925A', '#D2925A', '#C7CBD3', '#C7CBD3', '#F2C14E', '#F2C14E', '#A88BFA', '#F4EEE3'];
export const frameFor = (level: number) => FRAME_COLOR[Math.max(1, Math.min(10, level)) - 1];

export interface CardChoices {
  card_color?: string | null;
  card_emblem?: string | null;
  catchphrase?: string | null;
  fav_wrestler?: string | null;
}
export interface Look { color: GearColor; emblem: Emblem; catchphrase: string | null; favWrestler: string | null }

/** What everyone actually sees: the owner's choices, with anything they haven't unlocked swapped for the default. */
export function lookFor(choices: CardChoices | null | undefined, level: number): Look {
  const ch = choices ?? {};
  return {
    color: GEAR_COLORS.find((x) => x.key === ch.card_color && x.unlock <= level) ?? GEAR_COLORS[0],
    emblem: EMBLEMS.find((x) => x.key === ch.card_emblem && x.unlock <= level) ?? EMBLEMS[0],
    catchphrase: ch.catchphrase?.trim().slice(0, CATCHPHRASE_MAX) || null,
    favWrestler: ch.fav_wrestler?.trim().slice(0, FAV_MAX) || null,
  };
}

/** The badges shown on a card: the ones they chose AND have really earned, in their order. */
export function shownBadges(showcase: string[] | null | undefined, badges: Badge[]): Badge[] {
  return (showcase ?? [])
    .filter((k) => !NOT_SHOWABLE.has(k))
    .map((k) => badges.find((b) => b.key === k))
    .filter((b): b is Badge => !!b && b.earned)
    .slice(0, SHOWCASE_MAX);
}

/** Tap a badge on/off your card; adding a fourth drops the oldest. */
export function toggleShowcase(showcase: string[], key: string): string[] {
  if (showcase.includes(key)) return showcase.filter((k) => k !== key);
  return [...showcase, key].slice(-SHOWCASE_MAX);
}

/** What's next to unlock, so there's always something to chase. */
export function nextUnlock(level: number): { level: number; items: string[] } | null {
  const items = [
    ...GEAR_COLORS.filter((x) => x.unlock > level).map((x) => ({ at: x.unlock, name: `${x.name} colours` })),
    ...EMBLEMS.filter((x) => x.unlock > level).map((x) => ({ at: x.unlock, name: `${x.name} emblem` })),
  ];
  if (!items.length) return null;
  const at = Math.min(...items.map((i) => i.at));
  return { level: at, items: items.filter((i) => i.at === at).map((i) => i.name) };
}
