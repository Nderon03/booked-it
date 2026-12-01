import { announcedOrder, runningOrder, type OrderMatch } from '../order.ts';

const m = (key: string, sort: number, a: string, b: string, sourceUrl?: string): OrderMatch => ({ key, sort, sourceUrl, sides: [{ label: a, names: a.split(' & ') }, { label: b, names: b.split(' & ') }] });
const card = [
  m('tag', 1, 'Je’Von Evans & Penta', 'Los Americanos', 'f#tag'),
  m('gable', 2, 'Chad Gable', 'Big Cass', 'f#gable'),
  m('ic', 3, 'IYO SKY', 'Sol Ruca', 'f#ic'),
];

test('before the show: the order the source lists them', () => {
  const o = announcedOrder(card, ['f#roman', 'f#gable', 'f#tag', 'f#ic']);
  expect([...o].sort((a, b) => a[1] - b[1]).map(([k]) => k)).toEqual(['gable', 'tag', 'ic']);
});

test('once results are in: the order they actually happened', () => {
  const report = `Raw opened with Roman Reigns addressing the crowd. IYO SKY defeated Sol Ruca to retain the Women's Intercontinental Championship.
    Backstage, Adam Pearce spoke with Penta. Chad Gable defeated Big Cass with the Chaos Theory.
    In the main event, Je'Von Evans & Penta retained the tag titles against Los Americanos.`;
  const o = runningOrder(report, card)!;
  expect([...o].sort((a, b) => a[1] - b[1]).map(([k]) => k)).toEqual(['ic', 'gable', 'tag']);
});

test('a report that barely covers the card changes nothing', () => {
  expect(runningOrder('Chad Gable defeated Big Cass.', card)).toBeNull();
  expect(runningOrder('Penta was mentioned. Much later on, a different story. '.repeat(3), card)).toBeNull();
});
