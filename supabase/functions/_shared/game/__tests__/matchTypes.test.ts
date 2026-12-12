import { matchQuestions } from '../templates.ts';
import { MATCH_TYPES, detectType } from '../matchTypes.ts';
import { parseResults } from '../parser.ts';
import type { MatchDef, Stipulation } from '../types.ts';

const singles = (names: string[]) => names.map((n) => ({ label: n, names: [n] }));
const kinds = (m: MatchDef) => matchQuestions(m).map((q) => q.kind);

describe('each match type asks its own questions (remembered per type)', () => {
  it('Money in the Bank: who grabs the briefcase, from everyone in it', () => {
    const qs = matchQuestions({ key: 'mitb', stipulation: 'mitb_ladder', name: "Men's Money in the Bank", sides: singles(['A1', 'B1', 'C1', 'D1', 'E1', 'F1']) });
    expect(qs.map((q) => q.kind)).toEqual(['winner']);
    expect(qs[0].prompt).toMatch(/grabs the briefcase/);
    expect(qs[0].options.map((o) => o.label)).toEqual(['A1', 'B1', 'C1', 'D1', 'E1', 'F1']);
  });

  it('Elimination Chamber: winner, first eliminated, most eliminations', () => {
    expect(kinds({ key: 'ec', stipulation: 'elimination_chamber', sides: singles(['A1', 'B1', 'C1', 'D1', 'E1', 'F1']) })).toEqual(['winner', 'first_eliminated', 'most_eliminations']);
  });

  it('Survivor Series (teams): winning team, first eliminated, sole survivor (yes — who / no)', () => {
    const qs = matchQuestions({ key: 'ss', stipulation: 'survivor_series', sides: [{ label: 'Team A', names: ['A1', 'A2', 'A3', 'A4', 'A5'] }, { label: 'Team B', names: ['B1', 'B2', 'B3', 'B4', 'B5'] }] });
    expect(qs.map((q) => q.kind)).toEqual(['winner', 'first_eliminated', 'sole_survivor']);
    expect(qs[0].options.map((o) => o.label)).toEqual(['Team A', 'Team B']);
    const sole = qs[2];
    expect(sole.options).toHaveLength(11);
    expect(sole.options[0].label).toBe('Yes: A1');
    expect(sole.options.at(-1)).toMatchObject({ key: 'no', label: 'No, more than one survives' });
  });

  it('Survivor Series with team members not announced yet: only the winning team', () => {
    expect(kinds({ key: 'ss', stipulation: 'survivor_series', sides: [{ label: 'Team A', names: ['Team A'] }, { label: 'Team B', names: ['Team B'] }] })).toEqual(['winner']);
  });

  it('WarGames: winning team + who gets the winning fall', () => {
    expect(kinds({ key: 'wg', stipulation: 'wargames', sides: [{ label: 'Team A', names: ['A1', 'A2', 'A3', 'A4'] }, { label: 'Team B', names: ['B1', 'B2', 'B3', 'B4'] }] })).toEqual(['winner', 'fall']);
  });

  it('Battle royal: winner (surprise allowed), first eliminated, most eliminations', () => {
    const qs = matchQuestions({ key: 'br', stipulation: 'battle_royal', sides: singles(['A1', 'B1', 'C1']) });
    expect(qs.map((q) => q.kind)).toEqual(['winner', 'first_eliminated', 'most_eliminations']);
    expect(qs[0].options.at(-1)).toMatchObject({ isCatchAll: true });
  });

  it('Royal Rumble keeps its full pack incl. most eliminations and Iron Man', () => {
    expect(kinds({ key: 'rr', stipulation: 'rumble', name: "Men's Royal Rumble", sides: singles(['A1', 'B1']) })).toEqual(['winner', 'first_eliminated', 'iron_man', 'most_eliminations', 'entrant_1', 'entrant_30']);
  });

  it('Hell in a Cell: pinfall/submission finish, no DQ option; TLC / ladder: winner only', () => {
    const hiac = matchQuestions({ key: 'h', stipulation: 'hell_in_a_cell', sides: singles(['A1', 'B1']) });
    expect(hiac[1].options.map((o) => o.key)).toEqual(['pinfall', 'submission', 'other']);
    expect(kinds({ key: 't', stipulation: 'tlc', sides: singles(['A1', 'B1']) })).toEqual(['winner']);
  });

  it('every type in the registry builds a card without errors', () => {
    for (const t of MATCH_TYPES) {
      const qs = matchQuestions({ key: 'x', stipulation: t.key as Stipulation, name: t.label, sides: [{ label: 'T1', names: ['A1', 'A2'] }, { label: 'T2', names: ['B1', 'B2'] }] });
      expect(qs.length).toBeGreaterThan(0);
      for (const q of qs) expect(new Set(q.options.map((o) => o.key)).size).toBe(q.options.length); // unique option keys
    }
  });
});

describe('recognising the type from WWE wording', () => {
  it.each([
    ["Men's Money in the Bank Ladder Match", 'mitb_ladder'],
    ['Elimination Chamber Match', 'elimination_chamber'],
    ['the 5-on-5 Traditional Survivor Series Elimination Match', 'survivor_series'],
    ["Women's WarGames Match", 'wargames'],
    ['a 20-man Battle Royal', 'battle_royal'],
    ['Hell in a Cell', 'hell_in_a_cell'],
    ['a Tables, Ladders and Chairs Match', 'tlc'],
    ['a Ladder Match for the title', 'ladder'],
    ['a Street Fight', 'no_dq'],
    ['Finn Bálor vs. Gunther in a Demon Rules Match', 'no_dq'],
    ['a Bloodline Rules Match', 'no_dq'],
    ['a Tribal Combat Match', 'no_dq'],
    ['a Weaponized Steel Cage Match', 'cage'],
    ['a Texas Death Match', 'no_dq'],
    ['a Backlot Brawl', 'no_dq'],
    ['"The Demon" Finn Bálor vs. Gunther', 'standard'],
    ["the Men's Royal Rumble Match", 'rumble'],
    ['a regular singles match', 'standard'],
  ])('%s → %s', (text, key) => expect(detectType(text)).toBe(key));
});

describe('reading elimination matches (shapes from real reports, made-up names)', () => {
  const m: MatchDef = { key: 'ss', stipulation: 'survivor_series', sides: [{ label: 'Team Red', names: ['Ray Mist', 'Pen Ta', 'Ray Fen', 'Dra Gonlee', 'El Grand'] }, { label: 'Team Blue', names: ['Cody Rho', 'Phil Punk', 'Seth Roll', 'Lars Knight', 'Jay Evans'] }] };
  const read = (text: string) => {
    const qs = matchQuestions(m).map((d) => ({ id: d.key, kind: d.kind, matchKey: d.matchKey, options: d.options.map((o) => ({ id: o.label, key: o.key, label: o.label, isCatchAll: o.isCatchAll })) }));
    return Object.fromEntries(parseResults(text, qs, [{ key: m.key, sides: m.sides, stipulation: m.stipulation }]).map((a) => [a.questionId, a.answer]));
  };
  const report = `Team Red defeated Team Blue in the traditional 5-on-5 Survivor Series match after Pen Ta survived a 3-on-1 disadvantage.
    Two others distracted Mist, but he still eliminated Knight. Evans was eliminated after taking three finishers.
    Roll eliminated Gonlee while Punk held off Team Red. Rho eliminated Ray Fen to make it 3-3.
    Pen Ta was the last one standing for Team Red and got triple teamed by Team Blue.
    Pen Ta eliminated Punk and landed a Destroyer on Roll to clinch the victory.`;

  it('winning team, first named elimination, sole survivor', () => {
    const a = read(report);
    expect(a['ss:winner']).toEqual(['Team Red']);
    expect(a['ss:first_eliminated']).toEqual(['Lars Knight']);
    expect(a['ss:sole_survivor']).toEqual(['Yes: Pen Ta']);
  });

  it('an explicit "first eliminated" beats report order', () => {
    expect(read('Team Red defeated Team Blue. Jay Evans was the first eliminated. Roll eliminated Gonlee.')['ss:first_eliminated']).toEqual(['Jay Evans']);
  });

  it('several survivors → "No"', () => {
    expect(read('Team Red defeated Team Blue. Pen Ta and Ray Fen both survived for Team Red.')['ss:sole_survivor']).toEqual(['No, more than one survives']);
  });

  it('a "last one standing" on the losing team is not a sole survivor', () => {
    expect(read('Team Red defeated Team Blue. Cody Rho was the last one standing for Team Blue.')['ss:sole_survivor']).toBeUndefined();
  });

  it('pronouns are never guessed: "allowing Roll to eliminate him" names nobody', () => {
    expect(read('Team Red defeated Team Blue. A Shining Wizard allowed Roll to eliminate him.')['ss:first_eliminated']).toBeUndefined();
  });
});
