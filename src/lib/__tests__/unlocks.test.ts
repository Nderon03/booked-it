import { showcaseChoice, unlockNews } from '../unlocks';

describe('unlock news', () => {
  it('nothing new → nothing to show', () => {
    expect(unlockNews({ level: 3, eventTier: 0, titles: [] }, { level: 3, eventTier: 0, titles: [] })).toBeNull();
  });
  it('a level up lists everything that level opened', () => {
    const n = unlockNews({ level: 1, eventTier: 0, titles: [] }, { level: 2, eventTier: 0, titles: [] })!;
    expect(n.levelUp).toBe(true);
    expect(n.items.map((i) => i.name)).toEqual(['Blue Brand colours', 'Lightning emblem', 'Spotlights arena', 'Shine effect']);
  });
  it('a better PLE finish and a new title show up too', () => {
    const n = unlockNews({ level: 4, eventTier: 0, titles: [] }, { level: 4, eventTier: 4, titles: ['ple_champion'] })!;
    expect(n.eventUp).toBe(true);
    expect(n.items.map((i) => i.key)).toEqual(['ple', 'fireworks', 'gold_pyro', 'ple_champion']);
    expect(showcaseChoice(n.items)).toEqual({ card_effect: 'fireworks', card_pattern: 'ple', card_title: 'ple_champion' });
  });
});
