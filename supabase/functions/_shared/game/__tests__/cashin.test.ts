import { cashInHolder, parseResults, type ParsableQuestion } from '../parser.ts';

const filler = 'In other action tonight, the match went back and forth with plenty of near falls before the finish. '.repeat(30);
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
