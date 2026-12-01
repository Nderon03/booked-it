import { cashInHolder, parseResults, type ParsableQuestion } from '../parser.ts';

const filler = 'Chad Gable def. Big Cass via pinfall.\nIYO SKY def. Sol Ruca to retain the title.\nThe 946 defeated Alpha Academy.\n';
const qs: ParsableQuestion[] = [
  { id: 'c', kind: 'mitb_cash_in', prompt: "Will Penta (men's briefcase) cash in Money in the Bank tonight?", options: [{ id: 'y', key: 'yes', label: 'Yes' }, { id: 'n', key: 'no', label: 'No' }] },
  { id: 's', kind: 'mitb_cash_in_success', prompt: 'If Penta cashes in tonight, do they win the title? (void if no cash-in)', options: [{ id: 'sy', key: 'yes', label: 'Yes' }, { id: 'sn', key: 'no', label: 'No' }] },
];
const read = (text: string) => Object.fromEntries(parseResults(text, qs, []).map((a) => [a.questionId, a.answer]));

test('finds the holder in the question', () => {
  expect(cashInHolder(qs[0].prompt)).toBe('Penta');
  expect(cashInHolder('If Tiffany Stratton cashes in tonight, do they win the title?')).toBe('Tiffany Stratton');
});

test('a full report with no cash-in → No, and the success question is void', () => {
  expect(read(`Chad Gable defeated Big Cass. ${filler} IYO SKY retained against Sol Ruca.`)).toEqual({ c: ['n'], s: 'void' });
});

test('a successful cash-in → Yes / Yes', () => {
  expect(read(`${filler} After the match, Penta cashed in his Money in the Bank contract and pinned Gunther to become the new World Heavyweight Champion.`)).toEqual({ c: ['y'], s: ['sy'] });
});

test('a failed cash-in → Yes / No', () => {
  expect(read(`${filler} Penta cashed in Money in the Bank but came up short as the champion retained.`)).toEqual({ c: ['y'], s: ['sn'] });
});

test('teased or stopped cash-ins go to the admin, short pages say nothing', () => {
  expect(read(`${filler} Penta tried to cash in but was attacked before the bell.`)).toEqual({ c: null, s: null });
  expect(read('Chad Gable defeated Big Cass.')).toEqual({});
});

test('a lineup page (no results yet) or fans talking about a cash-in proves nothing', () => {
  const lineup = 'Full results for Raw. Refresh for updates. Chad Gable vs. Big Cass. IYO SKY (c) vs Sol Ruca. '.repeat(20);
  expect(read(lineup)).toEqual({});
  expect(read(`${filler} Commenter Fig says what we're all thinking: "Penta should cash in on Roman."`)).toEqual({ c: ['n'], s: 'void' });
  expect(read(`${filler} Will Penta cash in at the PLE? We'll see.`)).toEqual({ c: ['n'], s: 'void' });
});

test('opinion about a future cash-in is not a cash-in (real Bleacher Report sentence)', () => {
  const opinion = 'WWE is pushing Penta so hard at this point, and justifiably so, that it is becoming increasingly difficult to imagine a scenario where he does not win the WWE or World Heavyweight Championship when he cashes in Money in the Bank.';
  expect(read(`${filler} ${opinion}`)).toEqual({ c: ['n'], s: 'void' });
  expect(read(`${filler} Penta cashes in Money in the Bank and pins Gunther to become World Heavyweight Champion!`)).toEqual({ c: ['y'], s: ['sy'] });
});
