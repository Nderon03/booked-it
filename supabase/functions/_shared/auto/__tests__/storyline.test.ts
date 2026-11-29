import { storylineActions, type SettledQuestion, type StoryMatch, type StoryRow } from '../storyline.ts';

const q = (key: string, kind: string, keys: string[], labels: string[] = [], status: SettledQuestion['status'] = 'settled'): SettledQuestion => ({ key, kind, matchKey: key.split(':')[0], status, correctKeys: keys, correctLabels: labels });
const m: StoryMatch = { key: 'ic', titleName: 'Intercontinental Championship', isTitleMatch: true, championSide: 0, sides: [{ label: 'Champ Co' }, { label: 'Chal Lee' }] };
const story: StoryRow[] = [
  { id: 'old', kind: 'champion', title: 'Intercontinental Title', holder: 'Champ Co', active: true },
  { id: 'case', kind: 'mitb', title: "men's briefcase", holder: 'Rex Calloway', active: true },
];

describe('storyline follows results', () => {
  it('a title change crowns the winner and ends the old reign', () => {
    const acts = storylineActions([q('ic:title_change', 'title_change', ['yes']), q('ic:winner', 'winner', ['chal-lee'], ['Chal Lee'])], [m], story);
    expect(acts).toEqual([{ type: 'new_champion', title: 'Intercontinental Championship', holder: 'Chal Lee', endIds: ['old'] }]);
  });
  it('no change without a clear single winner', () => {
    expect(storylineActions([q('ic:title_change', 'title_change', ['yes']), q('ic:winner', 'winner', [], [], 'void')], [m], story)).toEqual([]);
    expect(storylineActions([q('ic:title_change', 'title_change', ['yes'], [], 'open')], [m], story)).toEqual([]);
  });
  it('a successful defence records the champion if we did not know them yet', () => {
    expect(storylineActions([q('ic:title_change', 'title_change', ['no'])], [m], [])).toEqual([{ type: 'seed_champion', title: 'Intercontinental Championship', holder: 'Champ Co' }]);
    expect(storylineActions([q('ic:title_change', 'title_change', ['no'])], [m], story)).toEqual([]);
  });
  it('a cash-in uses up the briefcase (so the question stops appearing)', () => {
    expect(storylineActions([q('mitb:rex-calloway:cash_in', 'mitb_cash_in', ['yes'])], [], story)).toEqual([{ type: 'briefcase_used', id: 'case', holder: 'Rex Calloway' }]);
    expect(storylineActions([q('mitb:rex-calloway:cash_in', 'mitb_cash_in', ['no'])], [], story)).toEqual([]);
  });
});
