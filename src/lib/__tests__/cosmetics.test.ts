import { EMBLEMS, GEAR_COLORS, lookFor, nextUnlock, shownBadges, toggleShowcase } from '../cosmetics';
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
    expect(nextUnlock(1)).toEqual({ level: 2, items: ['Blue Brand colours', 'Lightning emblem'] });
    expect(nextUnlock(10)).toBeNull();
  });
});
