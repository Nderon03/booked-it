import { showQuestions, matchQuestions, SURPRISE_LABEL } from '../templates.ts';
import type { MatchDef } from '../types.ts';

const single = (key: string, a: string, b: string, extra: Partial<MatchDef> = {}): MatchDef => ({
  key,
  stipulation: 'standard',
  sides: [{ label: a, names: [a] }, { label: b, names: [b] }],
  ...extra,
});

describe('match questions follow the stipulation', () => {
  it('standard singles: winner (with No winner) + finish', () => {
    const qs = matchQuestions(single('m1', 'Alpha', 'Bravo'));
    expect(qs.map((q) => q.kind)).toEqual(['winner', 'finish']);
    expect(qs[0].options.map((o) => o.label)).toContain('No winner (draw / no contest)');
    expect(qs[1].options.map((o) => o.key)).toEqual(['pinfall', 'submission', 'dq', 'other', 'nc']);
  });

  it('ladder / I Quit / Last Man Standing: winner only, no "no winner"', () => {
    for (const stipulation of ['ladder', 'i_quit', 'last_man_standing', 'submission_match'] as const) {
      const qs = matchQuestions(single('m', 'A1', 'B1', { stipulation }));
      expect(qs.map((q) => q.kind)).toEqual(['winner']);
      expect(qs[0].options).toHaveLength(2);
    }
  });

  it('no DQ has no DQ finish; cage has escape', () => {
    expect(matchQuestions(single('m', 'A1', 'B1', { stipulation: 'no_dq' }))[1].options.map((o) => o.key)).toEqual(['pinfall', 'submission', 'other']);
    expect(matchQuestions(single('m', 'A1', 'B1', { stipulation: 'cage' }))[1].options.map((o) => o.key)).toContain('escape');
  });

  it('tag and multi-person matches ask who scores the fall', () => {
    const tag: MatchDef = { key: 't', stipulation: 'standard', sides: [{ label: 'A & B', names: ['A1', 'B1'] }, { label: 'C & D', names: ['C1', 'D1'] }] };
    const qs = matchQuestions(tag);
    expect(qs.find((q) => q.kind === 'fall')?.options.map((o) => o.label)).toEqual(['A1', 'B1', 'C1', 'D1']);
  });

  it('title matches ask whether the title changes hands; "No" is cheap and a bad Lock on it hurts', () => {
    const qs = matchQuestions(single('m', 'Champ', 'Challenger', { isTitleMatch: true, titleName: 'World Title' }));
    const tc = qs.find((q) => q.kind === 'title_change')!;
    expect(tc.prompt).toContain('World Title');
    const no = tc.options.find((o) => o.key === 'no')!;
    expect(no.points).toBeLessThan(tc.options.find((o) => o.key === 'yes')!.points);
    expect(no.lockPenalty).toBeGreaterThan(5);
  });
});

describe('Royal Rumble pack', () => {
  const rumble: MatchDef = { key: 'mens', stipulation: 'rumble', name: "Men's Royal Rumble", sides: ['W1', 'W2', 'W3'].map((n) => ({ label: n, names: [n] })) };
  const qs = matchQuestions(rumble);

  it('has the full set of Rumble questions', () => {
    expect(qs.map((q) => q.kind)).toEqual(['winner', 'first_eliminated', 'iron_man', 'most_eliminations', 'entrant_1', 'entrant_30', 'winner_entry_band', 'surprise_count']);
  });

  it('every person question includes a surprise option, worth more', () => {
    for (const q of qs.filter((x) => x.options.some((o) => o.label === 'W1'))) {
      const surprise = q.options.find((o) => o.isCatchAll)!;
      expect(surprise.label).toBe(SURPRISE_LABEL);
      expect(surprise.points).toBeGreaterThan(q.options[0].points);
    }
  });

  it('most eliminations allows ties', () => {
    expect(qs.find((q) => q.kind === 'most_eliminations')?.multiCorrect).toBe(true);
  });
});

describe('show-level questions', () => {
  it('Money in the Bank: asked every show while someone holds the briefcase', () => {
    const qs = showQuestions({ kind: 'raw', matches: [], mitbHolders: [{ name: 'Holder One', briefcase: "men's" }] });
    const cash = qs.find((q) => q.kind === 'mitb_cash_in')!;
    expect(cash.prompt).toContain('Holder One');
    expect(cash.adminConfirmOnly).toBe(false); // read from two full results reports (see cashin.test.ts)
    const no = cash.options.find((o) => o.key === 'no')!;
    expect(no.points).toBe(3);
    expect(no.lockPenalty).toBe(25); // you can't farm a safe Lock every week
    expect(qs.some((q) => q.kind === 'mitb_cash_in_success')).toBe(true);
  });

  it('title-change count and any-DQ appear when there are enough matches', () => {
    const qs = showQuestions({ kind: 'ple', matches: [single('a', 'A1', 'B1', { isTitleMatch: true }), single('b', 'C1', 'D1', { isTitleMatch: true })] });
    expect(qs.find((q) => q.kind === 'title_changes_count')?.options.map((o) => o.key)).toEqual(['0', '1', '2']);
    expect(qs.some((q) => q.kind === 'any_dq')).toBe(true);
  });

  it('futures have the early bonus and a "Someone else" option', () => {
    const [f] = showQuestions({ kind: 'futures', matches: [], futures: [{ key: 'mens', prompt: "Who wins the men's Rumble?", candidates: ['W1', 'W2'], mirrorQuestionKey: 'mens:winner' }] });
    expect(f.earlyBonus).toBe(true);
    expect(f.derived).toBe('mirror');
    expect(f.options.at(-1)?.isCatchAll).toBe(true);
  });

  it('keys are stable across regeneration', () => {
    const spec = { kind: 'ple' as const, matches: [single('a', 'A1', 'B1')] };
    expect(showQuestions(spec).map((q) => q.key)).toEqual(showQuestions(spec).map((q) => q.key));
  });
});

import { parseSides, parseEntrants, specFromRows } from '../cardSpec.ts';

describe('admin input parsing', () => {
  it('singles, tag teams, multi-person', () => {
    expect(parseSides('Alpha vs. Bravo')).toEqual([{ label: 'Alpha', names: ['Alpha'] }, { label: 'Bravo', names: ['Bravo'] }]);
    expect(parseSides('The Crew (Ace & Max) vs Leo & Kai')).toEqual([{ label: 'The Crew', names: ['Ace', 'Max'] }, { label: 'Leo & Kai', names: ['Leo', 'Kai'] }]);
    expect(parseSides('A vs B vs C')).toHaveLength(3);
    expect(parseEntrants('A\nB, C\n\n')).toHaveLength(3);
  });

  it('active Money in the Bank holders become questions; inactive ones do not', () => {
    const spec = specFromRows('smackdown', [], [
      { kind: 'mitb', title: "men's briefcase", holder: 'Holder', active: true },
      { kind: 'mitb', title: "women's briefcase", holder: 'Old', active: false },
    ]);
    expect(spec.mitbHolders).toEqual([{ name: 'Holder', briefcase: "men's briefcase" }]);
  });
});

describe('rumbles waiting for entrants', () => {
  it('a Rumble match with fewer than two entrants asks nothing yet', () => {
    const row = (sides: string[]) => ({ key: 'mrr', sort: 0, stipulation: 'rumble', name: "Men's Royal Rumble", sides: sides.map((n) => ({ label: n, names: [n] })), title_name: null, is_title_match: false, is_kickoff: false });
    expect(specFromRows('ple', [row([])], []).matches).toHaveLength(0);
    expect(specFromRows('ple', [row(['A1', 'B1'])], []).matches).toHaveLength(1);
  });
});

describe('Lock penalties', () => {
  it('only the safe-bet answers cost anything when a Lock misses', () => {
    const qs = showQuestions({
      kind: 'ple',
      matches: [
        { key: 'a', stipulation: 'standard', isTitleMatch: true, sides: [{ label: 'A1', names: ['A1'] }, { label: 'A2', names: ['A2'] }] },
        { key: 'b', stipulation: 'standard', isTitleMatch: true, sides: [{ label: 'B1', names: ['B1'] }, { label: 'B2', names: ['B2'] }] },
      ],
      mitbHolders: [{ name: 'Case Holder' }],
    });
    const penalised = qs.flatMap((q) => q.options.filter((o) => o.lockPenalty > 0).map((o) => `${q.kind}:${o.key}=${o.lockPenalty}`)).sort();
    expect(penalised).toEqual(['any_dq:no=15', 'mitb_cash_in:no=25', 'title_change:no=15', 'title_change:no=15', 'title_changes_count:0=10'].sort());
  });
});
