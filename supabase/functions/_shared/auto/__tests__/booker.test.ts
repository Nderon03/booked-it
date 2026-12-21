import { bookerAnswer, bookerFill, bookerQuestions, bookerTitles, bookerTopUp, rosterByGender, type RecentMatch, type StoryRow } from '../booker.ts';

const side = (...names: string[]) => ({ label: names.join(' & '), names });
const m = (starts_at: string, title_name: string | null, ...sides: ReturnType<typeof side>[]): RecentMatch => ({ starts_at, title_name, name: null, sides });

const story: StoryRow[] = [
  { kind: 'champion', title: 'Undisputed WWE Championship', holder: 'Sami Zayn', since: '2026-12-12', active: true },
  { kind: 'champion', title: 'Undisputed WWE Championship', holder: 'Sami Zayn', since: '2026-12-12', active: true },
  { kind: 'champion', title: 'Women’s World Championship', holder: 'Liv Morgan', since: '2026-12-15', active: true },
  { kind: 'champion', title: "WWE Women's Championship", holder: 'Tiffany Stratton', since: '2026-12-12', active: true },
  { kind: 'champion', title: 'Intercontinental Championship', holder: 'Chad Gable', since: '2026-12-12', active: true },
  { kind: 'champion', title: 'World Tag Team Championship', holder: 'Penta & Je’Von Evans', since: '2026-12-01', active: true },
  { kind: 'champion', title: "NXT Women's Championship", holder: 'Kendal Grey', since: '2026-12-15', active: true },
  { kind: 'mitb', title: "men's", holder: 'Penta', since: '2026-11-30', active: true },
];
const recent: RecentMatch[] = [
  m('2026-12-12', 'Undisputed WWE Championship', side('Sami Zayn'), side('Kevin Owens')),
  m('2026-12-12', "WWE Women's Championship", side('Tiffany Stratton'), side('Chelsea Green')),
  m('2026-12-05', null, side('Chelsea Green', 'Paige'), side('Tiffany Stratton', 'Blake Monroe')),
  m('2026-12-12', null, side('Finn Bálor'), side('Gunther')),
  m('2026-12-15', null, side('Cody Rhodes'), side('Zilla Fatu')),
  m('2026-12-22', null, side('Roxanne Perez'), side('Becky Lynch')),
  m('2026-12-18', "WWE Women’s Tag Team Championship", side('Charlotte Flair', 'Tatum Paxley'), side('The Irresistible Forces')),
  m('2026-12-15', "NXT Women's Championship", side('Fatal Influence'), side('Kendal Grey', 'Wren Sinclair')),
  m('2026-12-08', null, side('Some Newcomer'), side('Another Newcomer')),
];

describe('Booker mode', () => {
  it('picks the main singles titles, biggest first, and skips tag and NXT titles', () => {
    expect(bookerTitles(story).map((t) => t.title)).toEqual(['Undisputed WWE Championship', 'Women’s World Championship', "WWE Women's Championship", 'Intercontinental Championship']);
  });

  it('splits recent wrestlers into men and women, leaving out teams and people it can’t tell', () => {
    const r = rosterByGender(recent, story);
    expect(r.men).toEqual(expect.arrayContaining(['Sami Zayn', 'Kevin Owens', 'Gunther', 'Finn Bálor', 'Cody Rhodes', 'Zilla Fatu']));
    expect(r.women).toEqual(expect.arrayContaining(['Tiffany Stratton', 'Chelsea Green', 'Paige', 'Blake Monroe', 'Becky Lynch', 'Roxanne Perez', 'Charlotte Flair']));
    for (const team of ['The Irresistible Forces', 'Fatal Influence']) {
      expect(r.men).not.toContain(team);
      expect(r.women).not.toContain(team);
    }
    expect([...r.men, ...r.women]).not.toContain('Some Newcomer');
    // the known roster is in even without a recent match, after the people seen wrestling
    expect(r.men).toContain('Oba Femi');
    expect(r.women).toContain('Rhea Ripley');
    expect(r.men.indexOf('Oba Femi')).toBeGreaterThan(r.men.indexOf('Zilla Fatu'));
    expect(r.men.filter((n) => r.women.includes(n))).toEqual([]);
  });

  it('builds the Rumble card: both Rumbles, the titles and the briefcase', () => {
    const qs = bookerQuestions({ target: { title: 'Royal Rumble 2027' }, story, recent, rumbles: [
      { key: 'mens-royal-rumble', name: "Men's Royal Rumble", sides: [] },
      { key: 'womens-royal-rumble', name: "Women's Royal Rumble", sides: [side('Bayley')] },
    ] });
    expect(qs.map((q) => q.key)).toEqual([
      'booker:rumble:mens-royal-rumble', 'booker:rumble:womens-royal-rumble',
      'booker:holder:undisputed-wwe', 'booker:holder:women-s-world', 'booker:holder:wwe-women-s', 'booker:holder:intercontinental',
      'booker:cashin:penta',
    ]);
    const mens = qs[0].options.map((o) => o.label);
    expect(mens).toContain('Cody Rhodes');
    expect(mens).not.toContain('Becky Lynch');
    expect(mens.at(-1)).toBe('Someone else');
    expect(qs[1].options[0].label).toBe('Bayley'); // declared entrants first
    const wwe = qs[2];
    expect(wwe.prompt).toBe('Who holds the Undisputed WWE Championship after Royal Rumble 2027?');
    expect(wwe.options[0]).toMatchObject({ label: 'Sami Zayn', points: 20 });
    expect(wwe.options[1]).toMatchObject({ label: 'Kevin Owens', points: 35 });
    expect(wwe.options.filter((o) => /women|&/i.test(o.label))).toEqual([]);
    const womens = qs[4].options.map((o) => o.label);
    expect(womens.slice(0, 2)).toEqual(['Tiffany Stratton', 'Chelsea Green']);
    expect(womens.some((l) => l.includes('&'))).toBe(false); // tag sides are never contenders
    expect(qs[6].options.map((o) => [o.key, o.points, o.lockPenalty])).toEqual([['yes', 35, 0], ['no', 15, 10]]);
  });

  it('repairs a thin card: adds missing calls and names, up to the usual list size only', () => {
    const rumbles = [{ key: 'mens-royal-rumble', name: "Men's Royal Rumble", sides: [] }];
    const fresh = bookerQuestions({ target: { title: 'Royal Rumble 2027' }, story, recent, rumbles });
    const thin = fresh.filter((q) => !q.key.startsWith('booker:rumble:')).map((q) => ({
      key: q.key, labels: q.kind === 'futures_winner' ? [q.options[0].label, 'Someone else'] : q.options.map((o) => o.label),
    }));
    const fill = bookerFill(fresh, thin);
    expect(fill.questions.map((q) => q.key)).toEqual(['booker:rumble:mens-royal-rumble']);
    const wwe = fill.names.find((n) => n.key === 'booker:holder:undisputed-wwe')!;
    expect(wwe.add[0]).toEqual({ label: 'Kevin Owens', points: 35 });
    expect(wwe.add.map((a) => a.label)).not.toContain('Sami Zayn');
    expect(wwe.add.map((a) => a.label)).not.toContain('Someone else');
    expect(wwe.add.map((a) => a.label)).toContain('Oba Femi'); // the whole roster, not a short list
    expect(fill.names.some((n) => n.key.startsWith('booker:cashin:'))).toBe(false);
    // a full card is left alone
    const full = fresh.map((q) => ({ key: q.key, labels: q.options.map((o) => o.label) }));
    expect(bookerFill(fresh, full)).toEqual({ questions: [], names: [], prices: [] });
    // a list already at the cap gets nothing more, even if the roster has moved on
    const capped = full.map((f) => f.key === 'booker:holder:undisputed-wwe' ? { ...f, labels: [...Array.from({ length: 80 }, (_, i) => `N${i}`), 'Someone else'] } : f);
    expect(bookerFill(fresh, capped).names).toEqual([]);
  });

  it('rarer calls are worth more: favourites, contenders, long shots, then anyone off the list', () => {
    const qs = bookerQuestions({ target: { title: 'Royal Rumble 2027' }, story, recent, rumbles: [{ key: 'mens-royal-rumble', name: "Men's Royal Rumble", sides: [] }] });
    const pts = (q: (typeof qs)[number], l: string) => q.options.find((o) => o.label === l)?.points;
    const rumble = qs[0];
    expect(pts(rumble, 'Cody Rhodes')).toBe(25); // star with recent matches
    expect(pts(rumble, 'Big E')).toBe(60); // on the roster, nothing recent
    expect(pts(rumble, 'Someone else')).toBe(75);
    expect(new Set(rumble.options.map((o) => o.points))).toEqual(new Set([25, 40, 60, 75]));
    const wwe = qs[1];
    expect(pts(wwe, 'Sami Zayn')).toBe(20);
    expect(pts(wwe, 'Kevin Owens')).toBe(35);
    expect(pts(wwe, 'Big E')).toBe(55);
    // an untouched card that was priced the old flat way gets the new prices
    const old = qs.map((q) => ({ key: q.key, labels: q.options.map((o) => o.label), points: q.options.map(() => 30) }));
    const fill = bookerFill(qs, old);
    expect(fill.prices).toContainEqual({ key: rumble.key, label: 'Big E', points: 60 });
    expect(fill.prices.some((p) => p.key.startsWith('booker:cashin:'))).toBe(false);
  });

  it('a non-Rumble PLE has no Rumble questions', () => {
    const qs = bookerQuestions({ target: { title: 'Elimination Chamber 2027' }, story, recent, rumbles: [] });
    expect(qs.some((q) => q.key.includes('rumble'))).toBe(false);
    expect(qs[0].prompt).toContain('after Elimination Chamber 2027');
  });

  it('adds newly declared entrants and new champions to open questions', () => {
    expect(bookerTopUp('booker:rumble:mens-royal-rumble', ['Cody Rhodes', 'Someone else'], { story, rumbles: [{ key: 'mens-royal-rumble', sides: [side('Cody Rhodes'), side('Jey Uso')] }] })).toEqual([{ label: 'Jey Uso', points: 40 }]);
    const changed: StoryRow[] = [...story.filter((r) => r.title !== 'Intercontinental Championship'), { kind: 'champion', title: 'Intercontinental Championship', holder: 'Ethan Page', since: '2027-01-05', active: true }];
    expect(bookerTopUp('booker:holder:intercontinental', ['Chad Gable', 'Someone else'], { story: changed, rumbles: [] })).toEqual([{ label: 'Ethan Page', points: 35 }]);
    expect(bookerTopUp('booker:cashin:penta', ['Yes', 'No'], { story, rumbles: [] })).toEqual([]);
  });

  describe('settling once the PLE is over', () => {
    const opts = (...labels: string[]) => [...labels.map((l) => ({ key: l.toLowerCase().replace(/\W+/g, '-'), label: l, isCatchAll: false })), { key: 'someone-else', label: 'Someone else', isCatchAll: true }];
    const ctx = (over: Partial<Parameters<typeof bookerAnswer>[2]> = {}) => ({ story, target: new Map(), targetEndsAt: '2027-02-06T21:00:00Z', bookerOpenedAt: '2026-12-22T00:00:00Z', ...over });

    it('the Rumble winner comes from the Rumble result, anyone unlisted is "Someone else"', () => {
      const target = new Map([['mens-royal-rumble:winner', { status: 'settled', correctLabels: ['Cody Rhodes'] }], ['womens-royal-rumble:winner', { status: 'settled', correctLabels: ['Rhea Ripley'] }]]);
      expect(bookerAnswer('booker:rumble:mens-royal-rumble', opts('Cody Rhodes', 'Gunther'), ctx({ target }))?.optionKeys).toEqual(['cody-rhodes']);
      expect(bookerAnswer('booker:rumble:womens-royal-rumble', opts('Bayley'), ctx({ target }))?.optionKeys).toEqual(['someone-else']);
      expect(bookerAnswer('booker:rumble:mens-royal-rumble', opts('Cody Rhodes'), ctx())).toBeNull();
    });

    it('the champion comes from the title records (duplicates are fine, two different holders are not)', () => {
      expect(bookerAnswer('booker:holder:undisputed-wwe', opts('Sami Zayn', 'Kevin Owens'), ctx())?.optionKeys).toEqual(['sami-zayn']);
      const messy: StoryRow[] = [...story, { kind: 'champion', title: 'Undisputed WWE Championship', holder: 'Kevin Owens', since: '2027-02-06', active: true }];
      expect(bookerAnswer('booker:holder:undisputed-wwe', opts('Sami Zayn', 'Kevin Owens'), ctx({ story: messy }))).toBeNull();
    });

    it('the briefcase: still held is No, used during the run is Yes', () => {
      const yn = [{ key: 'yes', label: 'Yes', isCatchAll: false }, { key: 'no', label: 'No', isCatchAll: false }];
      expect(bookerAnswer('booker:cashin:penta', yn, ctx())?.optionKeys).toEqual(['no']);
      const used: StoryRow[] = story.map((r) => (r.kind === 'mitb' ? { ...r, active: false, updated_at: '2027-01-12T03:00:00Z' } : r));
      expect(bookerAnswer('booker:cashin:penta', yn, ctx({ story: used }))?.optionKeys).toEqual(['yes']);
      const longAgo: StoryRow[] = story.map((r) => (r.kind === 'mitb' ? { ...r, active: false, updated_at: '2026-12-01T03:00:00Z' } : r));
      expect(bookerAnswer('booker:cashin:penta', yn, ctx({ story: longAgo }))).toBeNull();
    });
  });
});
