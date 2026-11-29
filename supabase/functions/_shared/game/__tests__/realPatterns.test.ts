/**
 * Regression tests for wording seen on real results sites (wwe.com, Fightful, Wrestling Inc,
 * Sacnilk, Khel Now, CBS Sports, Sportskeeda) in Nov 2026 and for Royal Rumble 2025.
 * Sentences are paraphrased with made-up names; the SHAPE of each sentence is what matters.
 */
import { parseResults, htmlToText, type ParsableQuestion, type ParsableMatch } from '../parser.ts';
import { showQuestions } from '../templates.ts';
import type { MatchDef } from '../types.ts';

function card(matches: MatchDef[]) {
  const defs = showQuestions({ kind: 'ple', matches });
  const questions: ParsableQuestion[] = defs.map((d) => ({ id: d.key, kind: d.kind, matchKey: d.matchKey, options: d.options.map((o) => ({ id: o.label, key: o.key, label: o.label, isCatchAll: o.isCatchAll })) }));
  const pm: ParsableMatch[] = matches.map((m) => ({ key: m.key, sides: m.sides, name: m.name, stipulation: m.stipulation, championSide: m.championSide }));
  return { questions, pm };
}
const read = (text: string, matches: MatchDef[], showDate = '2026-11-17T01:00:00Z') => {
  const { questions, pm } = card(matches);
  return Object.fromEntries(parseResults(text, questions, pm, { showDate }).map((a) => [a.questionId, a.answer]));
};
const one = (n: string) => ({ label: n, names: [n] });
const singles = (key: string, a: string, b: string, extra: Partial<MatchDef> = {}): MatchDef => ({ key, stipulation: 'standard', sides: [one(a), one(b)], ...extra });

describe('results-list shapes', () => {
  it('"Result: A defeated B by pinfall." and "A def. B via DQ"', () => {
    const a = read('Result: Ace Hart defeated Max Vale by pinfall.\nNova Lee def. Kim Ray via DQ', [singles('m1', 'Ace Hart', 'Max Vale'), singles('m2', 'Nova Lee', 'Kim Ray')]);
    expect(a['m1:winner']).toEqual(['Ace Hart']);
    expect(a['m1:finish']).toEqual(['Pinfall']);
    expect(a['m2:winner']).toEqual(['Nova Lee']);
    expect(a['m2:finish']).toEqual(['DQ / count-out']);
  });

  it('"Heading Match: A (c) def. B via Pinfall (finisher on B) (2-1)."', () => {
    const a = read('Tag Team Championship – 2/3 Falls Match: #CREW (Jo Pike & Tom Bell) (c) def. Rust Kings (Al Dorn & Cy Sabe) via Pinfall (Big Finish on Dorn) (2-1).', [
      { key: 't', stipulation: 'standard', isTitleMatch: true, championSide: 0, sides: [{ label: '#CREW', names: ['Jo Pike', 'Tom Bell'] }, { label: 'Rust Kings', names: ['Al Dorn', 'Cy Sabe'] }] },
    ]);
    expect(a['t:winner']).toEqual(['#CREW']);
    expect(a['t:finish']).toEqual(['Pinfall']);
    expect(a['t:title_change']).toEqual(['No — champion retains']); // champion won
  });

  it('team named by its members: "Cy Moss & Lee Hart of The 808 def. The Twins"', () => {
    const a = read('Cy Moss & Lee Hart of The 808 def. The Twins to grab the advantage.', [
      { key: 'w', stipulation: 'standard', sides: [{ label: 'The 808', names: ['Cy Moss', 'Lee Hart'] }, { label: 'The Twins', names: ['Jon Twin', 'Jim Twin'] }] },
    ]);
    expect(a['w:winner']).toEqual(['The 808']);
  });

  it('"Referee stoppage" is its own finish', () => {
    const a = read('Singles Match: Dan Pratt def. Ned Frey via referee stoppage', [singles('m', 'Dan Pratt', 'Ned Frey')]);
    expect(a['m:finish']).toEqual(['Referee stoppage / other']);
  });

  it('a heading "A (c) vs. B Result: …" never credits the side named last in the heading', () => {
    const a = read("Women's Tag Team Championship: Mia & Bo (c) vs. Lia Reed & Fay Hale Result: Match ended after outside interference; Mia and Bo retained.", [
      { key: 'wt', stipulation: 'standard', isTitleMatch: true, championSide: 0, sides: [{ label: 'Mia & Bo', names: ['Mia', 'Bo'] }, { label: 'Fierce Two', names: ['Lia Reed', 'Fay Hale'] }] },
    ]);
    expect(a['wt:winner']).toBeUndefined(); // nothing usable: wait for another source
  });

  it('"A def. B via no contest" → no winner, and the title stays', () => {
    const a = read("Women's Tag Team Championship: Mia and Bo def. Fierce Two via no contest caused by outside interference", [
      { key: 'wt', stipulation: 'standard', isTitleMatch: true, championSide: 0, sides: [{ label: 'Mia & Bo', names: ['Mia', 'Bo'] }, { label: 'Fierce Two', names: ['Lia Reed', 'Fay Hale'] }] },
    ]);
    expect(a['wt:winner']).toEqual(['No winner (draw / no contest)']);
    expect(a['wt:finish']).toEqual(['No contest / draw']);
    expect(a['wt:title_change']).toEqual(['No — champion retains']);
  });
});

describe('prose shapes', () => {
  it('one sentence reporting three matches is read clause by clause (finishes do not leak)', () => {
    const a = read('Sho Kato defeated Tim Toa, Mia and Bo retained the titles after interference, and Dan Pratt defeated Ned Frey via referee stoppage.\nResult: Sho Kato defeated Tim Toa by pinfall.', [
      singles('a', 'Sho Kato', 'Tim Toa'),
      singles('b', 'Dan Pratt', 'Ned Frey'),
    ]);
    expect(a['a:winner']).toEqual(['Sho Kato']);
    expect(a['a:finish']).toEqual(['Pinfall']);
    expect(a['b:winner']).toEqual(['Dan Pratt']);
    expect(a['b:finish']).toEqual(['Referee stoppage / other']);
  });

  it('a move called "Eat Defeat" is not a result', () => {
    const a = read('Despite Rin hitting Bea with Eat Defeat, Bea responded with an elbow drop to win the match.\nBea def. Rin', [singles('m', 'Bea', 'Rin')]);
    expect(a['m:winner']).toEqual(['Bea']);
  });

  it('previews and history are ignored ("will defend… since dethroning…")', () => {
    const a = read('Mia and Bo will be putting their titles on the line for the first time since dethroning Fierce Two last month.', [
      { key: 'wt', stipulation: 'standard', isTitleMatch: true, championSide: 0, sides: [{ label: 'Mia & Bo', names: ['Mia', 'Bo'] }, { label: 'Fierce Two', names: ['Lia Reed', 'Fay Hale'] }] },
    ]);
    expect(a).toEqual({});
  });

  it('"related articles" headlines dated to another show are ignored', () => {
    const a = read('SmackDown November 20, 2026 Results, Winners & Full Recap: Ken Ott Defeats Gus Thor', [singles('m', 'Ken Ott', 'Gus Thor')], '2026-11-14T01:00:00Z');
    expect(a).toEqual({});
    const same = read('SmackDown November 13, 2026 Results: Ken Ott Defeats Gus Thor', [singles('m', 'Ken Ott', 'Gus Thor')], '2026-11-14T01:00:00Z');
    expect(same['m:winner']).toEqual(['Ken Ott']); // US date vs UTC: a day either side is fine
  });

  it('a page that contradicts itself gives "unknown", never a guess', () => {
    const a = read('Ace Hart def. Max Vale.\nMax Vale def. Ace Hart.', [singles('m', 'Ace Hart', 'Max Vale')]);
    expect(a['m:winner']).toBeNull();
  });

  it('title change worked out from the champion side when the page doesn’t say "retains"', () => {
    const m = (stipulation: MatchDef['stipulation'] = 'standard') => [singles('t', 'Champ Co', 'Chal Lee', { isTitleMatch: true, championSide: 0, stipulation })];
    expect(read('Champ Co def. Chal Lee', m())['t:title_change']).toEqual(['No — champion retains']);
    expect(read('Chal Lee def. Champ Co via pinfall', m())['t:title_change']).toEqual(['Yes — new champion']);
    expect(read('Chal Lee def. Champ Co via DQ', m())['t:title_change']).toBeUndefined(); // DQ: titles usually don't change — wait
    expect(read('Chal Lee def. Champ Co', m('ladder'))['t:title_change']).toEqual(['Yes — new champion']);
    expect(read('Iris Sky def. Raya Rod to capture the Women’s Title', [singles('t', 'Raya Rod', 'Iris Sky', { isTitleMatch: true, championSide: 0 })])['t:title_change']).toEqual(['Yes — new champion']);
  });
});

describe('Royal Rumble prose', () => {
  const women: MatchDef = { key: 'wrr', stipulation: 'rumble', name: "Women's Royal Rumble", sides: ['Iza Sky', 'Liv Moor', 'Rox Pere', 'Bia Bel', 'Bay Lee', 'Car Flair', 'Nia Jax'].map(one) };
  const men: MatchDef = { key: 'mrr', stipulation: 'rumble', name: "Men's Royal Rumble", sides: ['Rey Mist', 'Pen Ta', 'Jay Oso', 'Lo Paul', 'Lars Knight'].map(one) };
  const D = '2025-02-02T01:00:00Z';

  it('winners, with the year and the other Rumble kept out', () => {
    const a = read(`Car Flair wins the 2025 Women’s Royal Rumble
      Jay Oso won the Royal Rumble
      The first former Women’s Royal Rumble winner to enter the match was Bia Bel at No. 10.
      2024 Royal Rumble winner Bay Lee entered at No. 12.
      Rey Mist won the 2019 Royal Rumble.`, [women, men], D);
    expect(a['wrr:winner']).toEqual(['Car Flair']);
    expect(a['mrr:winner']).toEqual(['Jay Oso']);
  });

  it('surname only, when it is unique among the entrants', () => {
    expect(read("Flair wins the women's Royal Rumble match.", [women], D)['wrr:winner']).toEqual(['Car Flair']);
  });

  it('entrant numbers from prose and parentheses', () => {
    const a = read(`The match began as Iza Sky entered at the unenviable No. 1 spot, with Liv Moor entering at the equally unlucky No. 2.
      Rey Mist entered at No. 1 with Pen Ta starting at No. 2.
      Lars Knight (No. 29) and Lo Paul (No. 30) completed the entrants.`, [women, men], D);
    expect(a['wrr:entrant_1']).toEqual(['Iza Sky']);
    expect(a['mrr:entrant_1']).toEqual(['Rey Mist']);
    expect(a['mrr:entrant_30']).toEqual(['Lo Paul']);
  });

  it('an unannounced #30 is not pinned on whoever was named earlier in the sentence', () => {
    const a = read('Stars like Car Flair (No. 27), Gia Ulia (No. 28) and Hall of Famer Nikki Belle (No. 30) all entered the match.', [women], D);
    expect(a['wrr:entrant_30']).toBeUndefined();
  });

  it('first eliminated: only the subject of the sentence counts', () => {
    expect(read('Rox Pere was the first to be eliminated thanks to Bay Lee before Bia Bel joined the match.', [women], D)['wrr:first_eliminated']).toEqual(['Rox Pere']);
    expect(read('Bay Lee tossed Rox Pere over the top rope for the first elimination.', [women], D)['wrr:first_eliminated']).toBeUndefined();
  });
});

describe('htmlToText', () => {
  it('decodes numeric entities and breaks blocks into lines', () => {
    expect(htmlToText('<p>Tag Titles &#8211; Ladder Match: A def. B</p><p>Next</p>')).toContain('Tag Titles – Ladder Match: A def. B\n');
    expect(htmlToText('Women&#8217;s &amp; Men&rsquo;s')).toBe("Women’s & Men's");
  });
});

describe('Rumble results-list forms', () => {
  const men: MatchDef = { key: 'mrr', stipulation: 'rumble', name: "Men's Royal Rumble", sides: ['Jet Row', 'Ace Hart', 'Bo Malo'].map(one) };
  it('"Most eliminations: X (6)", "First eliminated: X", "Iron man: X", "X was the #1 entrant"', () => {
    const a = read('Most eliminations: Jet Row (6)\nFirst eliminated: Bo Malo\nIron man: Ace Hart\nBo Malo was the #1 entrant.', [men], '2025-02-02T01:00:00Z');
    expect(a['mrr:most_eliminations']).toEqual(['Jet Row']);
    expect(a['mrr:first_eliminated']).toEqual(['Bo Malo']);
    expect(a['mrr:iron_man']).toEqual(['Ace Hart']);
    expect(a['mrr:entrant_1']).toEqual(['Bo Malo']);
  });
});
