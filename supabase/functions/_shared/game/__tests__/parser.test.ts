import { parseResults, type ParsableQuestion, type ParsableMatch } from '../parser.ts';
import { showQuestions } from '../templates.ts';
import type { MatchDef } from '../types.ts';

/** Turn generated question defs into "database" questions with ids. */
function card(matches: MatchDef[]) {
  const defs = showQuestions({ kind: 'ple', matches });
  const questions: ParsableQuestion[] = defs.map((d) => ({ id: d.key, kind: d.kind, matchKey: d.matchKey, options: d.options.map((o) => ({ id: `${d.key}/${o.key}`, key: o.key, label: o.label, isCatchAll: o.isCatchAll })) }));
  const pm: ParsableMatch[] = matches.map((m) => ({ key: m.key, sides: m.sides, name: m.name, stipulation: m.stipulation }));
  return { questions, pm };
}
const answers = (out: ReturnType<typeof parseResults>) => Object.fromEntries(out.map((a) => [a.questionId, a.answer]));

const singles = (key: string, a: string, b: string, extra: Partial<MatchDef> = {}): MatchDef => ({ key, stipulation: 'standard', sides: [{ label: a, names: [a] }, { label: b, names: [b] }], ...extra });

describe('results parser', () => {
  const matches = [
    singles('m1', 'Ace Hartley', 'Brick Malone', { isTitleMatch: true, titleName: 'World Title' }),
    singles('m2', 'Cora Vance', 'Dahlia Stone'),
    { key: 'm3', stipulation: 'standard' as const, sides: [{ label: 'The Skylines', names: ['Jet Rowe', 'Kai Rowe'] }, { label: 'Iron Pact', names: ['Max Brand', 'Leo Brand'] }] },
    singles('m4', 'Nova Reyes', 'Opal King'),
  ];
  const { questions, pm } = card(matches);

  const text = `
    Ace Hartley def. Brick Malone via pinfall to retain the World Title.
    Dahlia Stone defeated Cora Vance by submission.
    The Skylines defeated Iron Pact when Kai Rowe pinned Leo Brand.
    Nova Reyes vs. Opal King ended in a no contest after a brawl.
  `;
  const a = answers(parseResults(text, questions, pm));

  it('reads winners, including when the winner is named second in the match', () => {
    expect(a['m1:winner']).toEqual(['m1:winner/ace-hartley']);
    expect(a['m2:winner']).toEqual(['m2:winner/dahlia-stone']);
    expect(a['m3:winner']).toEqual(['m3:winner/the-skylines']);
  });

  it('reads finishes and title changes', () => {
    expect(a['m1:finish']).toEqual(['m1:finish/pinfall']);
    expect(a['m2:finish']).toEqual(['m2:finish/submission']);
    expect(a['m1:title_change']).toEqual(['m1:title_change/no']);
  });

  it('reads who scored the fall in a tag match', () => {
    expect(a['m3:fall']).toEqual(['m3:fall/kai-rowe']);
  });

  it('no contest → No winner', () => {
    expect(a['m4:winner']).toEqual(['m4:winner/no-winner']);
  });

  it('a match the article does not mention gives no answer (the question waits)', () => {
    const out = parseResults('Ace Hartley def. Brick Malone.', questions, pm);
    expect(out.find((x) => x.questionId === 'm2:winner')).toBeUndefined();
  });

  it('a line that does not say how it ended gives no finish answer', () => {
    const out = answers(parseResults('Ace Hartley def. Brick Malone to retain.', questions, pm));
    expect(out['m1:finish']).toBeUndefined();
  });

  it('ambiguous finish wording is never guessed', () => {
    // "submission attempt" mentions both a pin and a submission: no answer (waits), never a guess
    const out = answers(parseResults('Ace Hartley def. Brick Malone by pinfall after a submission attempt.', questions, pm));
    expect(out['m1:finish']).toBeUndefined();
    const out2 = answers(parseResults('Ace Hartley def. Brick Malone by pinfall. Ace Hartley def. Brick Malone by submission.', questions, pm));
    expect(out2['m1:finish']).toBeNull(); // the page contradicts itself → unknown
  });

  describe('who scored the fall, from match write-ups (SmackDown, 4 Dec 2026)', () => {
    const tag = [{ key: 't1', stipulation: 'standard' as const, sides: [{ label: 'Chelsea Green & Paige', names: ['Chelsea Green', 'Paige'] }, { label: 'Tiffany Stratton & Blake Monroe', names: ['Tiffany Stratton', 'Blake Monroe'] }] }];
    const t = card(tag);
    const fall = (text: string) => answers(parseResults(text, t.questions, t.pm))['t1:fall'];
    const GREEN = ['t1:fall/chelsea-green'];

    it('reads the finish told as a story, by surname or first name', () => {
      // Wrestling Inc
      expect(fall(`Chelsea Green and Paige def. Tiffany Stratton and Blake Monroe via pinfall.
        Monroe moves out of the way and lansd a boot on Green’s midsection, but Green sits dwon into a pin on Monroe.
        Stratton breaks the fall and Monroe fires off right hands on the interfering Paige’s spine.
        Paige trips up Stratton while the referee is focused on Paige, and Green delivers the Unprettier to Stratton for the win.`)).toEqual(GREEN);
      // PWMania
      expect(fall(`Chelsea climbed the turnbuckles, but Monroe knocked her down and Stratton followed with a spinebuster for two.
        Paige recovered and delivered a German suplex. Green capitalized by hitting Stratton with the Unpretti-HER and securing the pinfall.
        Winners: Paige & Chelsea Green via Pinfall`)).toEqual(GREEN);
      // Ringside News
      expect(fall(`Tiffany hits a spinebuster for a near fall before sending Chelsea into the corner and kicking her.
        Chelsea hits the UnprettiHER for the three count. Winners: Paige and Chelsea Green`)).toEqual(GREEN);
    });

    it('passive wording, and a loser named first', () => {
      expect(fall('Blake Monroe was pinned by Paige after a Rampaige.')).toEqual(['t1:fall/paige']);
      expect(fall('Stratton ate the Unprettier and Green got the pin.')).toEqual(GREEN);
    });

    it('a page that names two different scorers gives no answer, and near falls never count', () => {
      expect(fall('Green hits the Unprettier for the win. Paige hits Rampaige for the three count.')).toBeNull();
      expect(fall('Green hits the Unprettier for a near fall, but Stratton kicks out.')).toBeUndefined();
    });
  });

  it('a DQ finish voids "who scores the fall"', () => {
    const out = answers(parseResults('The Skylines defeated Iron Pact by disqualification.', questions, pm));
    expect(out['m3:fall']).toBe('void');
    expect(out['m3:finish']).toEqual(['m3:finish/dq']);
  });

  it('new champion', () => {
    const out = answers(parseResults('Brick Malone defeated Ace Hartley via pinfall to win the World Title.', questions, pm));
    expect(out['m1:title_change']).toEqual(['m1:title_change/yes']);
    expect(out['m1:winner']).toEqual(['m1:winner/brick-malone']);
  });

  it('every answer is one of the question options and carries evidence', () => {
    for (const x of parseResults(text, questions, pm)) {
      const q = questions.find((qq) => qq.id === x.questionId)!;
      if (Array.isArray(x.answer)) for (const id of x.answer) expect(q.options.map((o) => o.id)).toContain(id);
      expect(x.evidence.length).toBeGreaterThan(0);
    }
  });
});

describe('Rumble parsing', () => {
  const rumble: MatchDef = { key: 'mr', stipulation: 'rumble', name: "Men's Royal Rumble", sides: ['Ace Hartley', 'Brick Malone', 'Jet Rowe'].map((n) => ({ label: n, names: [n] })) };
  const other = singles('m1', 'Ace Hartley', 'Max Brand');
  const { questions, pm } = card([other, rumble]);

  it('winner must come from a line naming this Rumble', () => {
    const text = `Ace Hartley def. Max Brand via pinfall.
      Jet Rowe won the Men's Royal Rumble, last eliminating Brick Malone.
      Brick Malone was the first eliminated.
      Ace Hartley lasted the longest.
      Brick Malone and Jet Rowe tied for the most eliminations.
      Brick Malone entered at #1. Jet Rowe was entrant number 30.`;
    const a = answers(parseResults(text, questions, pm));
    expect(a['mr:winner']).toEqual(['mr:winner/jet-rowe']);
    expect(a['mr:first_eliminated']).toEqual(['mr:first_eliminated/brick-malone']);
    expect(a['mr:iron_man']).toEqual(['mr:iron_man/ace-hartley']);
    expect(a['mr:most_eliminations']).toEqual(['mr:most_eliminations/brick-malone', 'mr:most_eliminations/jet-rowe']);
    expect(a['m1:winner']).toEqual(['m1:winner/ace-hartley']);
    expect(a['mr:entrant_1']).toEqual(['mr:entrant_1/brick-malone']);
    expect(a['mr:entrant_30']).toEqual(['mr:entrant_30/jet-rowe']);
  });

  it('does not take another match winner as the Rumble winner', () => {
    const a = answers(parseResults('Ace Hartley wins against Max Brand.', questions, pm));
    expect(a['mr:winner']).toBeUndefined();
  });
});

describe('group names written without "The" (Wrestlepalooza 2026)', () => {
  const m: MatchDef = { key: 'me', stipulation: 'standard', sides: [{ label: 'Seth Rollins & CM Punk', names: ['Seth Rollins', 'CM Punk'] }, { label: 'The 946', names: ['The 946'] }] };
  const other: MatchDef = { key: 'up', stipulation: 'standard', sides: [{ label: 'Ford', names: ['Ford'] }, { label: 'Andrews', names: ['Andrews'] }] };
  const { questions, pm } = card([m, other]);
  const text = `
    The Profits scored the win when Ford hit a huge frog splash to get the pin.
    The Demon then heads to the top rope and hits a Coup de Grace on GUNTHER for the win.
    946 (Carmelo Hayes & Cruz Montana) def. Seth Rollins & CM Punk via Pinfall
  `;
  const a = answers(parseResults(text, questions, pm));

  it('reads "946 def. …" as The 946 winning, by pinfall', () => {
    expect(a['me:winner']).toEqual(['me:winner/the-946']);
    expect(a['me:finish']).toEqual(['me:finish/pinfall']);
  });

  it('"The Profits" / "The Demon" are not The 946; the fall goes to the group that won', () => {
    expect(a['me:fall']).toEqual(['me:fall/the-946']);
  });
});
