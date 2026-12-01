import { ARTS, EFFECTS, EMBLEMS, GEAR_COLORS, PATTERNS, TITLES, lookFor, nextUnlock, shownBadges, toggleShowcase } from '../cosmetics';
import type { Badge } from '../progress';

const badge = (key: string, tier: number): Badge => ({ key, name: key, how: '', icon: 'star', count: tier, steps: [1, 2, 3, 4], tier, tierName: tier ? 'Bronze' : null, next: 1, earned: tier > 0 });

describe('lookFor', () => {
  it('uses the defaults when nothing is chosen', () => {
    const l = lookFor(null, 1);
    expect(l.color.key).toBe(GEAR_COLORS[0].key);
    expect(l.emblem.key).toBe(EMBLEMS[0].key);
    expect(l.catchphrase).toBeNull();
  });
  it('shows a locked choice as the default, and the real one once unlocked', () => {
    expect(lookFor({ card_color: 'gold', card_emblem: 'trophy' }, 3)).toMatchObject({ color: { key: 'black' }, emblem: { key: 'star' } });
    expect(lookFor({ card_color: 'gold', card_emblem: 'trophy' }, 10)).toMatchObject({ color: { key: 'gold' }, emblem: { key: 'trophy' } });
  });
  it('ignores unknown keys and trims text', () => {
    const l = lookFor({ card_color: 'nope', catchphrase: '  Yes!  ', fav_wrestler: '   ' }, 10);
    expect(l.color.key).toBe('black');
    expect(l.catchphrase).toBe('Yes!');
    expect(l.favWrestler).toBeNull();
  });
});

describe('badges on the card', () => {
  const badges = [badge('perfect', 2), badge('blinder', 0), badge('regular', 1), badge('head-to-head', 3)];
  it('only shows badges that are really earned, and never private ones', () => {
    expect(shownBadges(['blinder', 'perfect', 'head-to-head', 'regular', 'missing'], badges).map((b) => b.key)).toEqual(['perfect', 'regular']);
  });
  it('toggles, keeping at most three', () => {
    expect(toggleShowcase(['a', 'b'], 'a')).toEqual(['b']);
    expect(toggleShowcase(['a', 'b', 'c'], 'd')).toEqual(['b', 'c', 'd']);
  });
});

describe('nextUnlock', () => {
  it('points at the next level with something new, and nothing at the top', () => {
    expect(nextUnlock(1)).toEqual({ level: 2, items: ['Blue Brand colours', 'Lightning emblem', 'Spotlights pattern', 'Shine effect'] });
    expect(nextUnlock(10)).toBeNull();
  });
});

describe('card extras', () => {
  it('art, arena and effect unlock by level; locked ones show the default', () => {
    expect(lookFor({ card_art: 'belt', card_pattern: 'crowd', card_effect: 'confetti' }, 4)).toMatchObject({ art: { key: 'medallion' }, pattern: { key: 'ropes' }, effect: { key: 'none' } });
    expect(lookFor({ card_art: 'belt', card_pattern: 'crowd', card_effect: 'confetti' }, 9)).toMatchObject({ art: { key: 'belt' }, pattern: { key: 'crowd' }, effect: { key: 'confetti' } });
  });
  it("titles need the badge tier (or level), checked against the owner's real badges", () => {
    const badges = [badge('blinder', 1), badge('perfect', 1), badge('week-streak', 3)];
    expect(lookFor({ card_title: 'the_blinder' }, 1, badges).title?.name).toBe('The Blinder');
    expect(lookFor({ card_title: 'perfectionist' }, 1, badges).title).toBeNull(); // needs Silver
    expect(lookFor({ card_title: 'iron_booker' }, 1, badges).title?.name).toBe('Iron Booker');
    expect(lookFor({ card_title: 'the_blinder' }, 1).title).toBeNull();
    expect(lookFor({ card_title: 'hall_of_famer' }, 10).title?.name).toBe('Hall of Famer');
  });
  it('keys are unique and level 1 has a choice of arena', () => {
    for (const list of [ARTS, PATTERNS, EFFECTS, TITLES]) expect(new Set(list.map((x: { key: string }) => x.key)).size).toBe(list.length);
    expect(PATTERNS.filter((p) => p.unlock === 1).length).toBeGreaterThan(1);
  });
});


describe('trying it on', () => {
  const { tryOnLook, lockedChoices, keepUnlocked } = require('../cosmetics');
  it('the preview shows locked picks; the list says what opens them; saving keeps only unlocked ones', () => {
    const picks = { card_color: 'hof', card_emblem: 'star', card_art: 'belt', card_effect: 'shimmer', card_title: 'iron_booker' };
    expect(tryOnLook(picks)).toMatchObject({ color: { key: 'hof' }, art: { key: 'belt' }, title: { key: 'iron_booker' } });
    expect(lockedChoices(picks, 3, []).map((l: { field: string }) => l.field)).toEqual(['card_color', 'card_art', 'card_title']);
    expect(keepUnlocked(picks, { card_color: 'red' }, 3, [])).toMatchObject({ card_color: 'red', card_emblem: 'star', card_art: null, card_effect: 'shimmer', card_title: null });
    expect(lockedChoices(picks, 10, [{ key: 'week-streak', tier: 3 }])).toEqual([]);
  });
});
