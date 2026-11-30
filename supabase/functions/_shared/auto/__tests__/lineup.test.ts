import { extractLineup, findLineupPreview, parseLineupLine } from '../lineup.ts';

// shaped like Fightful's real Raw preview for 30 Nov 2026
const article = `<article><p>Viewing information and lineup for WWE Raw on November 30, 2026</p>
<p><strong>WWE Raw (November 30, 2026)</strong></p><p>Venue: Simmons Bank Arena<br>Time: 8 pm ET</p>
<h3>Lineup</h3><ul><li>Roman Reigns to appear</li><li>946 to appear</li><li>Chad Gable vs. Big Cass</li>
<li>WWE World Tag Team Championships: Je&#8217;Von Evans &amp; Penta (c) vs. Los Americanos (Bravo Americano &amp; Rayo Americano)</li>
<li>WWE Women&#8217;s Intercontinental Championship: IYO SKY (c) vs Sol Ruca</li></ul>
<p>Fightful will have coverage of Raw beginning at 6 p.m. ET</p></article>`;

test('finds the preview for the right show and date', () => {
  const index = '<a href="/wrestling/wwe-smackdown-preview-start-time-how-to-watch-location-11-27/">SD</a><a href="/wrestling/wwe-raw-preview-start-time-how-to-watch-location-11-30/">Raw</a>';
  expect(findLineupPreview(index, 'raw', '2026-11-30')).toBe('https://www.fightful.com/wrestling/wwe-raw-preview-start-time-how-to-watch-location-11-30/');
  expect(findLineupPreview(index, 'raw', '2026-12-07')).toBeNull();
  expect(findLineupPreview(index, 'smackdown', '2026-11-27')).toMatch(/smackdown-preview.*11-27/);
});

test('reads the lineup lines and stops after them', () => {
  expect(extractLineup(article)).toEqual([
    'Roman Reigns to appear',
    '946 to appear',
    'Chad Gable vs. Big Cass',
    'WWE World Tag Team Championships: Je’Von Evans & Penta (c) vs. Los Americanos (Bravo Americano & Rayo Americano)',
    'WWE Women’s Intercontinental Championship: IYO SKY (c) vs Sol Ruca',
  ]);
  expect(extractLineup('<article><p>No card yet.</p></article>')).toEqual([]);
});

test('turns lines into matches: champion first, team members kept, appearances ignored', () => {
  expect(parseLineupLine('Roman Reigns to appear')).toEqual({ type: 'segment' });
  expect(parseLineupLine('Chad Gable vs. Big Cass')).toMatchObject({ type: 'match', sides: [{ label: 'Chad Gable' }, { label: 'Big Cass' }], titleName: null, championSide: null });
  expect(parseLineupLine('WWE World Tag Team Championships: Je’Von Evans & Penta (c) vs. Los Americanos (Bravo Americano & Rayo Americano)')).toMatchObject({
    type: 'match', titleName: 'WWE World Tag Team Championship', championSide: 0,
    sides: [{ label: 'Je’Von Evans & Penta', names: ['Je’Von Evans', 'Penta'] }, { label: 'Los Americanos', names: ['Bravo Americano', 'Rayo Americano'] }],
  });
  expect(parseLineupLine('Women’s Intercontinental Championship: Sol Ruca vs IYO SKY (c)')).toMatchObject({ sides: [{ label: 'IYO SKY' }, { label: 'Sol Ruca' }], championSide: 0 });
  expect(parseLineupLine('Street Fight: Sami Zayn vs. Bronson Reed')).toMatchObject({ type: 'match', titleName: null });
  expect(parseLineupLine('A huge announcement about the future vs the past of the company and more')).toMatchObject({ type: 'unknown' });
});
