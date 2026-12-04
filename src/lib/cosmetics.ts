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

import { OCCASIONS, occasion } from './occasions';

export interface GearColor {
  key: string; name: string; colors: [string, string]; accent: string; light?: boolean; unlock: number;
  /** animated colours: the colourways they slowly shift through on your gear and your card */
  cycle?: [string, string][];
  /** limited: only for those who played this occasion (lib/occasions) */
  occasion?: string;
}
export interface Emblem { key: string; name: string; icon: string; unlock: number }

/** unlock = the ladder level (1–10) that opens it */
export const GEAR_COLORS: GearColor[] = [
  { key: 'black', name: 'Classic Black', colors: ['#2A2B33', '#0C0C10'], accent: '#C7CBD3', unlock: 1 },
  { key: 'red', name: 'Belt Red', colors: ['#E5483F', '#4E0F0B'], accent: '#FFFFFF', unlock: 1 },
  { key: 'blue', name: 'Blue Brand', colors: ['#4D86F7', '#0D1D4F'], accent: '#BFD4FF', unlock: 2 },
  { key: 'green', name: 'Toxic Green', colors: ['#3FD07A', '#08321A'], accent: '#14151B', unlock: 3 },
  { key: 'pink', name: 'Hot Pink', colors: ['#FF5FA8', '#4C0A2B'], accent: '#FFFFFF', unlock: 4 },
  { key: 'inferno', name: 'Inferno', colors: ['#FF5A1F', '#4A0A06'], accent: '#FFFFFF', unlock: 4, cycle: [['#FF5A1F', '#4A0A06'], ['#E11D48', '#3A0617'], ['#F59E0B', '#5A2A00']] },
  { key: 'purple', name: 'Purple Reign', colors: ['#A88BFA', '#24124F'], accent: '#F2C14E', unlock: 5 },
  { key: 'orange', name: 'Sunset Flip', colors: ['#FF8A3D', '#5A1E02'], accent: '#14151B', light: true, unlock: 6 },
  { key: 'silver', name: 'Chrome', colors: ['#DADDE4', '#4A4E59'], accent: '#E5483F', light: true, unlock: 7 },
  { key: 'entrance', name: 'Entrance Lights', colors: ['#2563EB', '#070B2A'], accent: '#F2C14E', unlock: 7, cycle: [['#2563EB', '#070B2A'], ['#9333EA', '#14062E'], ['#DB2777', '#2A0618'], ['#0891B2', '#04202A']] },
  { key: 'gold', name: 'Gold Standard', colors: ['#F2C14E', '#5C410A'], accent: '#14151B', light: true, unlock: 8 },
  { key: 'mania', name: 'Mania Gold', colors: ['#F2C14E', '#3A1E06'], accent: '#FFFFFF', unlock: 1, occasion: 'occ_mania', cycle: [['#F2C14E', '#3A1E06'], ['#7C3AED', '#1A0636'], ['#E11D48', '#2A0410'], ['#38BDF8', '#071A33']] },
  { key: 'holo', name: 'Holo', colors: ['#7C3AED', '#1E1B4B'], accent: '#FFFFFF', unlock: 10, cycle: [['#7C3AED', '#1E1B4B'], ['#DB2777', '#3B0764'], ['#0891B2', '#172554'], ['#059669', '#2E1065'], ['#D97706', '#4C0519']] },
  { key: 'hof', name: 'Hall of Fame', colors: ['#F4EEE3', '#2B2216'], accent: '#F2C14E', light: true, unlock: 10 },
];

/** Ionicons names. Your emblem shows on whichever art you pick: medallion, mask or belt. */
export const EMBLEMS: Emblem[] = [
  { key: 'star', name: 'Star', icon: 'star', unlock: 1 },
  { key: 'flame', name: 'Flame', icon: 'flame', unlock: 1 },
  { key: 'flash', name: 'Lightning', icon: 'flash', unlock: 2 },
  { key: 'shield', name: 'Shield', icon: 'shield', unlock: 3 },
  { key: 'skull', name: 'Skull', icon: 'skull', unlock: 4 },
  { key: 'paw', name: 'Beast', icon: 'paw', unlock: 5 },
  { key: 'rocket', name: 'High Flyer', icon: 'rocket', unlock: 6 },
  { key: 'diamond', name: 'Diamond', icon: 'diamond', unlock: 7 },
  { key: 'storm', name: 'Storm', icon: 'thunderstorm', unlock: 8 },
  { key: 'trophy', name: 'Trophy', icon: 'trophy', unlock: 9 },
  { key: 'planet', name: 'Out of This World', icon: 'planet', unlock: 10 },
];

/** What sits beside your name. */
/** Your mask and belt change with your level's metal (MATERIALS below): a new look at each step. */
export const MASKS: { from: number; name: string }[] = [
  { from: 1, name: 'Rookie' }, { from: 3, name: 'Técnico' }, { from: 5, name: 'Winged' },
  { from: 7, name: 'Demon' }, { from: 9, name: 'Royal' }, { from: 10, name: 'Legend' },
];
export const BELTS: { from: number; name: string }[] = [
  { from: 1, name: 'Club title' }, { from: 3, name: 'Regional title' }, { from: 5, name: 'National title' },
  { from: 7, name: 'World title' }, { from: 9, name: 'Jewelled world title' }, { from: 10, name: 'Diamond world title' },
];

export interface CardArt { key: 'medallion' | 'mask' | 'belt'; name: string; unlock: number }
export const ARTS: CardArt[] = [
  { key: 'medallion', name: 'Medallion', unlock: 1 },
  { key: 'mask', name: 'Mask', unlock: 3 },
  { key: 'belt', name: 'Title belt', unlock: 5 },
];

/** The arena behind your card. */
/** `event` = the PLE tier that earns it (instead of a level). */
export interface Pattern { key: string; name: string; unlock: number; event?: number; occasion?: string }
export const PATTERNS: Pattern[] = [
  { key: 'ropes', name: 'Ring ropes', unlock: 1 },
  { key: 'canvas', name: 'Canvas', unlock: 1 },
  { key: 'spotlight', name: 'Spotlights', unlock: 2 },
  { key: 'cage', name: 'Steel cage', unlock: 3 },
  { key: 'stars', name: 'Starry', unlock: 4 },
  { key: 'flames', name: 'Flames', unlock: 6 },
  { key: 'tron', name: 'Entrance stage', unlock: 7 },
  { key: 'crowd', name: 'Sold out', unlock: 8 },
  { key: 'ple', name: 'Premium Live Event', unlock: 1, event: 1 },
  { key: 'mania', name: 'Stadium spectacular', unlock: 1, occasion: 'occ_mania' },
];

/** Something moving on the card. */
export interface Effect { key: string; name: string; unlock: number; event?: number; occasion?: string }
export const EFFECTS: Effect[] = [
  { key: 'none', name: 'None', unlock: 1 },
  { key: 'shimmer', name: 'Shine', unlock: 2 },
  { key: 'flashes', name: 'Camera flashes', unlock: 4 },
  { key: 'sweep', name: 'Spotlight sweep', unlock: 6 },
  { key: 'pyro', name: 'Pyro', unlock: 7 },
  { key: 'confetti', name: 'Confetti', unlock: 9 },
  { key: 'holo', name: 'Holographic', unlock: 10 },
  { key: 'fireworks', name: 'Fireworks', unlock: 1, event: 2 },
  { key: 'gold_pyro', name: 'Golden pyro', unlock: 1, event: 4 },
];

/** A title under your name, earned with a badge tier (or a level). Checked whenever the card is shown. */
export interface Title { key: string; name: string; badge?: string; tier?: number; level?: number; event?: number; occasion?: string }
export const TITLES: Title[] = [
  { key: 'the_blinder', name: 'The Blinder', badge: 'blinder', tier: 1 },
  { key: 'show_stealer', name: 'Show Stealer', badge: 'show-stealer', tier: 1 },
  { key: 'deep_diver', name: 'Deep Diver', badge: 'deep-diver', tier: 1 },
  { key: 'trivia_king', name: 'Trivia Royalty', badge: 'dc-champ', tier: 1 },
  { key: 'perfectionist', name: 'The Perfectionist', badge: 'perfect', tier: 2 },
  { key: 'lock_specialist', name: 'Lock Specialist', badge: 'lock-streak', tier: 2 },
  { key: 'ever_present', name: 'Ever-Present', badge: 'regular', tier: 2 },
  { key: 'deepest_cut', name: 'Deepest Cut', badge: 'deepest-cut', tier: 2 },
  { key: 'iron_booker', name: 'Iron Booker', badge: 'week-streak', tier: 3 },
  { key: 'hall_of_famer', name: 'Hall of Famer', level: 10 },
  { key: 'big_match', name: 'Big Match Player', event: 3 },
  { key: 'ple_champion', name: 'PLE Champion', event: 4 },
  { key: 'grandest_stage', name: 'Grandest Stage', occasion: 'occ_mania' },
];
export const TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold', 'Hall of Fame'];

/** Has this title been earned, given someone's level and badges? */
export function titleEarned(t: Title, level: number, badges: Pick<Badge, 'key' | 'tier'>[], eventTier = 0): boolean {
  if (t.occasion) return badges.some((b) => b.key === t.occasion);
  if (t.event !== undefined) return eventTier >= t.event;
  if (t.level !== undefined) return level >= t.level;
  return (badges.find((b) => b.key === t.badge)?.tier ?? 0) >= (t.tier ?? 1);
}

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
  card_art?: string | null;
  card_pattern?: string | null;
  card_effect?: string | null;
  card_title?: string | null;
}
export interface Look {
  color: GearColor; emblem: Emblem; catchphrase: string | null; favWrestler: string | null; art: CardArt; pattern: Pattern; effect: Effect; title: Title | null;
  /** best PLE tier (0–4): the PLE arena's lights get better with it */
  eventTier: number;
  /** the owner's level (1–10): the metal and finish of their art get better with it */
  level: number;
}

/**
 * The finish your art gets from your level: the metal of belt plates, medallion rims and mask trim,
 * gems from Main Eventer up and sparkle at the very top. Nobody picks it — it's earned.
 */
export interface Material { key: string; name: string; metal: [string, string, string]; ink: string; leather: boolean; gems: number; sparkle: boolean }
export const MATERIALS: { from: number; m: Material }[] = [
  { from: 1, m: { key: 'brass', name: 'Brass', metal: ['#E8C98E', '#B08A4E', '#5A421E'], ink: '#3E2C10', leather: true, gems: 0, sparkle: false } },
  { from: 3, m: { key: 'bronze', name: 'Bronze', metal: ['#F6C9A0', '#D2925A', '#6E3F17'], ink: '#4A2608', leather: false, gems: 0, sparkle: false } },
  { from: 5, m: { key: 'silver', name: 'Silver', metal: ['#FFFFFF', '#C7CBD3', '#5F6470'], ink: '#2B2F38', leather: false, gems: 0, sparkle: false } },
  { from: 7, m: { key: 'gold', name: 'Gold', metal: ['#FFF1B8', '#F2C14E', '#7A5208'], ink: '#4A3004', leather: false, gems: 2, sparkle: false } },
  { from: 9, m: { key: 'jewelled', name: 'Jewelled gold', metal: ['#FFF6D8', '#F5C451', '#8A5E0C'], ink: '#4A3004', leather: false, gems: 4, sparkle: true } },
  { from: 10, m: { key: 'diamond', name: 'Diamond', metal: ['#FFFFFF', '#DCE9F7', '#7F95B5'], ink: '#1E2A44', leather: false, gems: 8, sparkle: true } },
];
export function materialFor(level: number): Material {
  let m = MATERIALS[0].m;
  for (const x of MATERIALS) if (level >= x.from) m = x.m;
  return m;
}

/** Level items open with your level; PLE items with your best PLE finish. */
/** Limited items only with their occasion (passed in alongside badges, see lib/occasions). */
export const isOpen = (x: { unlock: number; event?: number; occasion?: string }, level: number, eventTier: number, earned: Pick<Badge, 'key'>[] = []) =>
  x.occasion ? earned.some((b) => b.key === x.occasion) : x.event !== undefined ? eventTier >= x.event : x.unlock <= level;
/** what opens it, for the lock label */
export const opensWith = (x: { unlock: number; event?: number; occasion?: string }) =>
  x.occasion ? occasion(x.occasion)?.how ?? 'a special show' : x.event !== undefined ? EVENT_WHY[x.event] : `level ${x.unlock}`;

/** What everyone actually sees: the owner's choices, with anything they haven't unlocked swapped for the default. */
export function lookFor(choices: CardChoices | null | undefined, level: number, badges: Pick<Badge, 'key' | 'tier'>[] = [], eventTier = 0): Look {
  const ch = choices ?? {};
  return {
    color: GEAR_COLORS.find((x) => x.key === ch.card_color && isOpen(x, level, eventTier, badges)) ?? GEAR_COLORS[0],
    emblem: EMBLEMS.find((x) => x.key === ch.card_emblem && x.unlock <= level) ?? EMBLEMS[0],
    catchphrase: ch.catchphrase?.trim().slice(0, CATCHPHRASE_MAX) || null,
    favWrestler: ch.fav_wrestler?.trim().slice(0, FAV_MAX) || null,
    art: ARTS.find((x) => x.key === ch.card_art && x.unlock <= level) ?? ARTS[0],
    pattern: PATTERNS.find((x) => x.key === ch.card_pattern && isOpen(x, level, eventTier, badges)) ?? PATTERNS[0],
    effect: EFFECTS.find((x) => x.key === ch.card_effect && isOpen(x, level, eventTier, badges)) ?? EFFECTS[0],
    title: TITLES.find((x) => x.key === ch.card_title && titleEarned(x, level, badges, eventTier)) ?? null,
    eventTier,
    level: Math.min(10, Math.max(1, level)),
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
    ...ARTS.filter((x) => x.unlock > level).map((x) => ({ at: x.unlock, name: `${x.name} art` })),
    ...PATTERNS.filter((x) => x.event === undefined && x.unlock > level).map((x) => ({ at: x.unlock, name: `${x.name} pattern` })),
    ...EFFECTS.filter((x) => x.event === undefined && x.unlock > level).map((x) => ({ at: x.unlock, name: `${x.name} effect` })),
  ];
  if (!items.length) return null;
  const at = Math.min(...items.map((i) => i.at));
  return { level: at, items: items.filter((i) => i.at === at).map((i) => i.name) };
}

// ── Try it on: preview anything, save only what you've unlocked ────────────────────────────
const EVERY_BADGE = [...new Set([...TITLES.map((t) => t.badge), ...OCCASIONS.map((o) => o.key)].filter(Boolean))].map((key) => ({ key: key!, tier: 4 }));

/** The card exactly as chosen, as if everything were unlocked (for the editor's preview). */
export function tryOnLook(choices: CardChoices): Look {
  return lookFor(choices, 99, EVERY_BADGE, 4);
}

/** Which of these choices aren't unlocked yet, and what opens each one. */
export function lockedChoices(choices: CardChoices, level: number, badges: Pick<Badge, 'key' | 'tier'>[], eventTier = 0): { field: keyof CardChoices; name: string; why: string }[] {
  const out: { field: keyof CardChoices; name: string; why: string }[] = [];
  const lvl = <T extends { key: string; name: string; unlock: number; event?: number; occasion?: string }>(field: keyof CardChoices, list: T[], kind: string) => {
    const x = list.find((i) => i.key === choices[field]);
    if (x && !isOpen(x, level, eventTier, badges)) out.push({ field, name: `${x.name} ${kind}`, why: opensWith(x) });
  };
  lvl('card_color', GEAR_COLORS, 'colours');
  lvl('card_emblem', EMBLEMS, 'emblem');
  lvl('card_art', ARTS, 'art');
  lvl('card_pattern', PATTERNS, 'arena');
  lvl('card_effect', EFFECTS, 'effect');
  const t = TITLES.find((x) => x.key === choices.card_title);
  if (t && !titleEarned(t, level, badges, eventTier)) out.push({ field: 'card_title', name: `“${t.name}” title`, why: t.occasion ? occasion(t.occasion)?.how ?? '' : t.event !== undefined ? EVENT_WHY[t.event] : t.level ? `level ${t.level}` : `${TIER_NAMES[t.tier ?? 1]} ${t.badge?.replace(/-/g, ' ')} badge` });
  return out;
}

/** Your choices with anything still locked put back to what you had saved. */
export function keepUnlocked(choices: CardChoices, saved: CardChoices, level: number, badges: Pick<Badge, 'key' | 'tier'>[], eventTier = 0): CardChoices {
  const out = { ...choices };
  for (const l of lockedChoices(choices, level, badges, eventTier)) (out as Record<string, unknown>)[l.field] = saved[l.field] ?? null;
  return out;
}

/** What earns each PLE tier, for the "earned by …" lines. */
export const EVENT_WHY = ['', 'playing a Premium Live Event', 'finishing in the top half at a PLE', 'finishing top 3 at a PLE', 'winning a PLE'];

