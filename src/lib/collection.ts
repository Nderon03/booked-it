/**
 * Your collection: every set of things you can unlock, and which you have. Pure, so the same list
 * drives the collection screen and its tests.
 */
import { ARTS, BELTS, EFFECTS, EMBLEMS, GEAR_COLORS, MASKS, MATERIALS, PATTERNS, TITLES, isOpen, titleEarned } from './cosmetics';
import type { Badge } from './progress';

export interface CollectionItem { key: string; name: string; got: boolean; why: string; swatch?: string[]; icon?: string; color?: string }
export interface CollectionGroup { title: string; icon: string; items: CollectionItem[] }

const lvl = (n: number) => `lvl ${n}`;
const opens = (x: { unlock: number; event?: number; occasion?: string }) => (x.occasion ? 'limited' : x.event !== undefined ? 'PLE' : lvl(x.unlock));
const TIER_COLOR = ['', '#D2925A', '#C7CBD3', '#F2C14E', '#A88BFA'];

export function collectionFor(level: number, badges: Badge[], occasions: { key: string; tier: number }[] = [], eventTier = 0): CollectionGroup[] {
  const earned = [...badges.filter((b) => b.earned), ...occasions];
  const tiered = [...badges.map((b) => ({ key: b.key, tier: b.tier })), ...occasions];
  return [
    { title: 'Ring gear colours', icon: 'color-palette-outline', items: GEAR_COLORS.map((k) => ({ key: k.key, name: k.name, got: isOpen(k, level, eventTier, earned), why: opens(k), swatch: [k.colors[0], k.colors[1], k.accent] })) },
    { title: 'Emblems', icon: 'star-outline', items: EMBLEMS.map((e) => ({ key: e.key, name: e.name, got: e.unlock <= level, why: lvl(e.unlock), icon: e.icon })) },
    { title: 'Card art', icon: 'brush-outline', items: ARTS.map((a) => ({ key: a.key, name: a.name, got: a.unlock <= level, why: lvl(a.unlock), icon: 'brush-outline' })) },
    { title: 'Masks', icon: 'happy-outline', items: MASKS.map((x) => ({ key: String(x.from), name: x.name, got: x.from <= level, why: lvl(x.from), icon: 'happy-outline' })) },
    { title: 'Belts', icon: 'trophy-outline', items: BELTS.map((x) => ({ key: String(x.from), name: x.name, got: x.from <= level, why: lvl(x.from), icon: 'trophy-outline' })) },
    { title: 'Finishes', icon: 'diamond-outline', items: MATERIALS.map((x) => ({ key: x.m.key, name: x.m.name, got: x.from <= level, why: lvl(x.from), swatch: [x.m.metal[0], x.m.metal[1], x.m.metal[2]] })) },
    { title: 'Arenas', icon: 'image-outline', items: PATTERNS.map((x) => ({ key: x.key, name: x.name, got: isOpen(x, level, eventTier, earned), why: opens(x), icon: 'image-outline' })) },
    { title: 'Effects', icon: 'sparkles-outline', items: EFFECTS.map((x) => ({ key: x.key, name: x.name, got: isOpen(x, level, eventTier, earned), why: opens(x), icon: 'sparkles-outline' })) },
    { title: 'Titles', icon: 'ribbon-outline', items: TITLES.map((t) => ({ key: t.key, name: t.name, got: titleEarned(t, level, tiered, eventTier), why: t.occasion ? 'limited' : t.event !== undefined ? 'PLE' : t.level ? lvl(t.level) : 'badge', icon: 'ribbon-outline' })) },
    { title: 'Badges', icon: 'ribbon-outline', items: badges.map((b) => ({ key: b.key, name: b.tierName ? `${b.name} · ${b.tierName}` : b.name, got: b.earned, why: 'not yet', icon: b.icon, color: TIER_COLOR[b.tier] || undefined })) },
  ];
}
