import { occasionsFor } from '../occasions';
import { lookFor, lockedChoices, titleEarned, TITLES } from '../cosmetics';

const shows = [{ id: 's1', title: 'WrestleMania 43 Night 1' }, { id: 's2', title: 'Raw' }];

test('only WrestleMania counts, and only your global rows', () => {
  expect(occasionsFor('me', [{ show_id: 's2', user_id: 'me', group_id: null }, { show_id: 's1', user_id: 'you', group_id: null }], shows)).toEqual([]);
  expect(occasionsFor('me', [{ show_id: 's1', user_id: 'me', group_id: null }], shows)).toEqual([{ key: 'occ_mania', tier: 4 }]);
});

test('limited items need the occasion, whatever your level or PLE tier', () => {
  const ch = { card_color: 'mania', card_pattern: 'mania', card_title: 'grandest_stage' };
  const none = lookFor(ch, 10, [], 4);
  expect([none.color.key, none.pattern.key, none.title]).not.toContain('mania');
  expect(none.title).toBeNull();
  const got = lookFor(ch, 1, [{ key: 'occ_mania', tier: 4 }]);
  expect([got.color.key, got.pattern.key, got.title?.key]).toEqual(['mania', 'mania', 'grandest_stage']);
  expect(lockedChoices(ch, 10, [], 4).map((l) => l.why)).toEqual(['playing WrestleMania', 'playing WrestleMania', 'playing WrestleMania']);
  expect(titleEarned(TITLES.find((t) => t.key === 'grandest_stage')!, 10, [], 4)).toBe(false);
});
