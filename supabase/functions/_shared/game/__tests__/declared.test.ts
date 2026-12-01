/** Results pages that put the winner on its own line (real lines from the 30 Nov 2026 Raw reports). */
import { parseResults, type ParsableMatch, type ParsableQuestion } from '../parser.ts';

const matches: ParsableMatch[] = [
  { key: 'gable', sides: [{ label: 'Chad Gable', names: ['Chad Gable'] }, { label: 'Big Cass', names: ['Big Cass'] }] },
  { key: 'tag', sides: [{ label: 'Je’Von Evans & Penta', names: ['Je’Von Evans', 'Penta'] }, { label: 'Los Americanos', names: ['Bravo Americano', 'Rayo Americano'] }], championSide: 0 },
  { key: 'ic', sides: [{ label: 'IYO SKY', names: ['IYO SKY'] }, { label: 'Sol Ruca', names: ['Sol Ruca'] }], championSide: 0 },
];
const q = (key: string, kind: string, opts: [string, string][]): ParsableQuestion => ({ id: `${key}:${kind}`, kind, matchKey: key, options: opts.map(([k, label]) => ({ id: `${key}:${kind}=${k}`, key: k, label })) });
const finish: [string, string][] = [['pinfall', 'Pinfall'], ['submission', 'Submission'], ['dq', 'DQ / count-out']];
const qs = [
  q('gable', 'winner', [['a', 'Chad Gable'], ['b', 'Big Cass']]), q('gable', 'finish', finish),
  q('tag', 'winner', [['a', 'Je’Von Evans & Penta'], ['b', 'Los Americanos']]), q('tag', 'finish', finish), q('tag', 'title_change', [['yes', 'Yes'], ['no', 'No']]),
  q('ic', 'winner', [['a', 'IYO SKY'], ['b', 'Sol Ruca']]),
];
const read = (text: string) => Object.fromEntries(parseResults(text, qs, matches).map((a) => [a.questionId, a.answer]));

test('PWMania style: "Winner: X via Pinfall"', () => {
  const r = read(`Chad Gable vs. Big Cass\nGable countered with an Olympic Slam from the ropes and scored the pinfall.\nWinner: Chad Gable via Pinfall\nWinners and STILL WWE World Tag Team Champions: Je’Von Evans & Penta via Pinfall\nWinner and STILL WWE Women’s Intercontinental Champion: IYO SKY via Pinfall`);
  expect(r).toMatchObject({ 'gable:winner': ['gable:winner=a'], 'gable:finish': ['gable:finish=pinfall'], 'tag:winner': ['tag:winner=a'], 'tag:title_change': ['tag:title_change=no'], 'ic:winner': ['ic:winner=a'] });
});

test('Ringside News style: ring-announcer lines', () => {
  const r = read(`The winner of the Singles Match, Chad Gable!\nThe winners and still the WWE World Tag Team Champions, “Mr. Money in the Bank” Penta and “The Young OG” Je’Von Evans!\nThe winner and still the WWE Women’s Intercontinental Champion, “The Genius of the Sky” IYO SKY!`);
  expect(r).toMatchObject({ 'gable:winner': ['gable:winner=a'], 'tag:winner': ['tag:winner=a'], 'tag:title_change': ['tag:title_change=no'], 'ic:winner': ['ic:winner=a'] });
});

test('a winner line that could belong to two matches is ignored, and previews are not results', () => {
  const two: ParsableMatch[] = [...matches, { key: 'penta-singles', sides: [{ label: 'Penta', names: ['Penta'] }, { label: 'Rey Fenix', names: ['Rey Fenix'] }] }];
  const r = Object.fromEntries(parseResults('Winner: Penta', qs, two).map((a) => [a.questionId, a.answer]));
  expect(r['tag:winner']).toBeUndefined();
  expect(read('The winner will face the champion next week: Chad Gable')).toEqual({});
});
