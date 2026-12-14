import { parseAnnouncement, startTimeET, isName } from '../announcements.ts';

const match = (h: string, d = '') => {
  const a = parseAnnouncement(h, d);
  if (a.type !== 'match') throw new Error(`not a match: ${JSON.stringify(a)}`);
  return a;
};

describe('WWE.com preview headlines (shapes seen on wwe.com, made-up names)', () => {
  it('"A battles B"', () => {
    const a = match('Chloe Grey battles Blair Monroe');
    expect(a.sides.map((s) => s.label)).toEqual(['Chloe Grey', 'Blair Monroe']);
    expect(a).toMatchObject({ titleName: null, championSide: null, stipulation: 'standard', confident: true });
  });

  it('"A & B join forces against C & D" → tag match, even when the description mentions a champion', () => {
    const a = match('Ken Owen & Finn Balar join forces against Gus Thor & Sam Zane', 'Ken Owen joins forces with Finn Balar against Gus Thor and Undisputed Champion Sam Zane.');
    expect(a.sides).toEqual([{ label: 'Ken Owen & Finn Balar', names: ['Ken Owen', 'Finn Balar'] }, { label: 'Gus Thor & Sam Zane', names: ['Gus Thor', 'Sam Zane'] }]);
    expect(a.titleName).toBeNull();
  });

  it('"A & B challenge Women’s Tag Team Champions C & D" → title match, champions known', () => {
    const a = match('Alexa Blue & Tara Paxton challenge WWE Women’s Tag Team Champions Mi Chin & B-Fab');
    expect(a.sides[0]).toEqual({ label: 'Mi Chin & B-Fab', names: ['Mi Chin', 'B-Fab'] });
    expect(a.championSide).toBe(0);
    expect(a.titleName).toBe('WWE Women’s Tag Team Championship');
  });

  it('"A challenges B for the X Championship" and "A defends the X Title against B"', () => {
    const a = match('Rey Fen challenges Ethan Paige for the Intercontinental Championship');
    expect(a.sides.map((s) => s.label)).toEqual(['Ethan Paige', 'Rey Fen']);
    expect(a.titleName).toBe('Intercontinental Championship');
    const b = match('Liv Morgana defends the Women’s World Title against Iyo Skye');
    expect(b.sides.map((s) => s.label)).toEqual(['Liv Morgana', 'Iyo Skye']);
    expect(b).toMatchObject({ championSide: 0, titleName: 'Women’s World Championship' });
  });

  it('stipulations from the headline or description', () => {
    expect(match('Cody Rhoades vs. Ken Owen in a Ladder Match').stipulation).toBe('ladder');
    expect(match('Ken Owen battles CM Punch', 'An unsanctioned No Holds Barred Match.').stipulation).toBe('no_dq');
    expect(match('Drew Mac faces Damian Pryce inside a Steel Cage').sides[1].label).toBe('Damian Pryce');
  });

  it('multi-person matches', () => {
    const a = match('Rey Fen, Chad Gabel and Big Kass collide in a Triple Threat Match');
    expect(a.sides.map((s) => s.label)).toEqual(['Rey Fen', 'Chad Gabel', 'Big Kass']);
  });

  it('names WWE writes oddly still count: #DIY, The 946, R-Truth, Je’Von, Bálor', () => {
    expect(isName('#DIY')).toBe(true);
    expect(isName('The 946')).toBe(true);
    expect(isName('R-Truth')).toBe(true);
    expect(isName('Je’Von Evans')).toBe(true);
    expect(isName('Finn Bálor')).toBe(true);
  });

  it('segments are not matches', () => {
    expect(parseAnnouncement('CM Punch kicks off SmackDown one day before Survivor Series').type).toBe('segment');
    expect(parseAnnouncement('SmackDown presents Danny’s Friendsgiving Party').type).toBe('segment');
    expect(parseAnnouncement('The Bloodline returns to address the WWE Universe').type).toBe('segment');
  });

  it('anything odd goes to the admin instead of onto the card', () => {
    expect(parseAnnouncement('A surprise opponent awaits the champion in a match you will not believe').type).toBe('unknown');
    expect(parseAnnouncement('who will be the mystery partner for the match').type).not.toBe('match');
  });

  it('Royal Rumble entrants', () => {
    expect(parseAnnouncement('Jay Oso declares for the 2027 Men’s Royal Rumble Match')).toEqual({ type: 'entrants', names: ['Jay Oso'], rumble: 'men' });
    expect(parseAnnouncement('Bay Lee and Liv Moor enter the Women’s Royal Rumble')).toEqual({ type: 'entrants', names: ['Bay Lee', 'Liv Moor'], rumble: 'women' });
  });
});

describe('start time from the description', () => {
  it('reads "tonight at 8 ET/7 CT" and special times', () => {
    expect(startTimeET('Don’t miss all the action, tonight at 8 ET/7 CT on USA.')).toMatchObject({ hour: 20, minute: 0, explicit: false });
    expect(startTimeET('Streaming live at 7:30 ET on Netflix')).toMatchObject({ hour: 19, minute: 30 });
    // WWE.com episode brief for a show abroad
    expect(startTimeET('Raw streams from Perth in Western Australia | 6 a.m. ET / 3 a.m. PT on Netflix.')).toEqual({ hour: 6, minute: 0, explicit: true });
    expect(startTimeET('Bayley vs. Vaquer | 8 p.m. ET')).toEqual({ hour: 20, minute: 0, explicit: true });
    expect(startTimeET('Beat 6 men in 6 ET')).toBeNull();
    expect(startTimeET('No time given')).toBeNull();
  });
});

import { kickoffLock } from '../announcements.ts';
describe('Kickoff matches', () => {
  it('are spotted from the headline or description', () => {
    const a = parseAnnouncement('Ace Hart battles Bo Malo', 'The two collide on the Royal Rumble Kickoff, streaming before the show.');
    expect(a).toMatchObject({ type: 'match', kickoff: true });
    expect(parseAnnouncement('Ace Hart battles Bo Malo on the pre-show')).toMatchObject({ kickoff: true });
    expect(parseAnnouncement('Ace Hart battles Bo Malo')).not.toHaveProperty('kickoff');
  });
  it('a card with a Kickoff match closes when the Kickoff starts', () => {
    expect(kickoffLock('2027-02-06T23:00:00.000Z')).toBe('2027-02-06T22:00:00.000Z');
  });
});

describe('field matches from announcements', () => {
  it('"A, B, C, D, E and F compete in the Money in the Bank Ladder Match"', () => {
    const a = parseAnnouncement('Ace Hart, Bo Malo, Cy Moss, Dan Pratt, Eli Vane and Finn Ross compete in the Men’s Money in the Bank Ladder Match');
    expect(a).toMatchObject({ type: 'match', stipulation: 'mitb_ladder' });
    if (a.type === 'match') expect(a.sides.map((s) => s.label)).toEqual(['Ace Hart', 'Bo Malo', 'Cy Moss', 'Dan Pratt', 'Eli Vane', 'Finn Ross']);
  });
  it('"Elimination Chamber: A vs. B vs. C vs. D vs. E vs. F"', () => {
    const a = parseAnnouncement('Elimination Chamber: Ace Hart vs. Bo Malo vs. Cy Moss vs. Dan Pratt vs. Eli Vane vs. Finn Ross');
    expect(a).toMatchObject({ type: 'match', stipulation: 'elimination_chamber' });
    if (a.type === 'match') expect(a.sides).toHaveLength(6);
  });
});
