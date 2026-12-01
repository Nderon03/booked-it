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

describe('PLE rewards', () => {
  const { lockedChoices } = require('../cosmetics');
  it('open with your best PLE finish, not your level', () => {
    const picks = { card_pattern: 'ple', card_effect: 'gold_pyro', card_title: 'ple_champion' };
    expect(lookFor(picks, 10, [], 0)).toMatchObject({ pattern: { key: 'ropes' }, effect: { key: 'none' }, title: null });
    expect(lookFor(picks, 1, [], 1)).toMatchObject({ pattern: { key: 'ple' }, effect: { key: 'none' }, title: null, eventTier: 1 });
    expect(lookFor(picks, 1, [], 4)).toMatchObject({ pattern: { key: 'ple' }, effect: { key: 'gold_pyro' }, title: { key: 'ple_champion' } });
    expect(lookFor({ card_effect: 'fireworks', card_title: 'big_match' }, 1, [], 3)).toMatchObject({ effect: { key: 'fireworks' }, title: { key: 'big_match' } });
  });
  it('say how to earn them, and never appear as level unlocks', () => {
    expect(lockedChoices({ card_effect: 'gold_pyro', card_title: 'big_match' }, 10, [], 2)).toEqual([
      { field: 'card_effect', name: 'Golden pyro effect', why: 'winning a PLE' },
      { field: 'card_title', name: '“Big Match Player” title', why: 'finishing top 3 at a PLE' },
    ]);
    for (let l = 1; l < 10; l++) expect(nextUnlock(l)?.items.join() ?? '').not.toMatch(/Premium|Fireworks|Golden/);
  });
});
