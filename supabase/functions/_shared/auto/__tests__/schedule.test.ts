import { parseWatchSchedule } from '../discovery.ts';
import { decideStart, easternToUtc, listingFor, upcomingFromSeriesPage, weeklySlot } from '../ple.ts';

// The shape of WWE.com's "where to watch" listing (as on every page in Nov 2026)
const LISTING = `
  <li><span>Raw</span><span>Monday at 8 ET/5 PT on</span><a>Netflix</a></li>
  <li><span>SmackDown</span><span>Fridays at 8 ET/7 CT on</span><a>USA</a></li>
  <li><span>WWE NXT</span><span>Tuesdays at 8 ET/7 CT on</span><a>The CW</a></li>
  <li><span>Royal Rumble</span><span>Saturday Feb. 6 at 6 ET / 3 PT on</span><a>ESPN</a> with the Unlimited Plan</li>
  <li><span>Wrestlepalooza</span><span>Saturday Dec. 12 at 6 a.m. ET / 3 a.m. PT on</span><a>ESPN</a></li>`;

describe('WWE.com schedule listing', () => {
  const entries = parseWatchSchedule(LISTING);

  it('reads weekly slots and one-off events, morning and evening', () => {
    expect(entries.find((e) => e.name === 'Raw')).toMatchObject({ weekday: 1, hour: 20, minute: 0, recurring: true });
    expect(entries.find((e) => e.name === 'SmackDown')).toMatchObject({ weekday: 5, hour: 20, recurring: true });
    expect(entries.find((e) => e.name === 'Royal Rumble')).toMatchObject({ weekday: 6, month: 2, day: 6, hour: 18, recurring: false });
    expect(entries.find((e) => e.name === 'Wrestlepalooza')).toMatchObject({ month: 12, day: 12, hour: 6, recurring: false }); // Perth: 6 a.m. ET
  });

  it('matches a PLE by name and date, never another event', () => {
    expect(listingFor('Royal Rumble 2027', '2027-02-06', entries)?.date).toBe('2027-02-06');
    expect(listingFor('Wrestlepalooza 2026', '2026-12-12', entries)?.date).toBe('2026-12-12');
    expect(listingFor('Royal Rumble 2027', '2027-05-06', entries)).toBeNull(); // date too far off
    expect(listingFor('Elimination Chamber 2027', '2027-02-27', entries)).toBeNull();
  });

  it('weekly slots for Raw and SmackDown', () => {
    expect(weeklySlot('raw', entries)).toMatchObject({ weekday: 1, hour: 20 });
    expect(weeklySlot('smackdown', entries)).toMatchObject({ weekday: 5, hour: 20 });
  });
});

describe('deciding a PLE start time', () => {
  const entries = parseWatchSchedule(LISTING);
  const rumbleSeries = `<a href="/shows/royalrumble/2027">x</a><time datetime="2027-02-06T23:00:00+00:00" class="datetime">02/06</time><time datetime="2026-01-31T19:00:00+00:00">31 January, 2026</time>`;
  const found = upcomingFromSeriesPage(rumbleSeries, 'royalrumble', new Date('2026-11-29T12:00:00Z'))!;

  it('the series page gives the exact start', () => {
    expect(found.startsAt).toBe('2027-02-06T23:00:00.000Z');
  });
  it('both WWE sources agree → set (Royal Rumble 2027: 6pm ET)', () => {
    expect(decideStart(listingFor('Royal Rumble 2027', found.date, entries), found.startsAt)).toEqual({ type: 'set', startsAt: '2027-02-06T23:00:00.000Z', sources: ['WWE.com schedule', 'WWE.com event page'] });
  });
  it('Wrestlepalooza in Perth: 6 a.m. ET = 11:00 UTC', () => {
    expect(decideStart(listingFor('Wrestlepalooza 2026', '2026-12-12', entries), '2026-12-12T11:00:00+00:00')).toMatchObject({ type: 'set', startsAt: '2026-12-12T11:00:00.000Z' });
  });
  it('disagreement → the earlier time, flagged', () => {
    const d = decideStart(listingFor('Royal Rumble 2027', '2027-02-06', entries), '2027-02-06T21:00:00Z');
    expect(d).toMatchObject({ type: 'conflict', startsAt: '2027-02-06T21:00:00.000Z' });
  });
  it('one source is enough; none → unknown', () => {
    expect(decideStart(null, '2027-02-06T23:00:00Z')).toMatchObject({ type: 'set' });
    expect(decideStart(null, null)).toEqual({ type: 'unknown' });
  });
  it('Eastern time across daylight saving', () => {
    expect(easternToUtc('2027-02-06', 18, 0)).toBe('2027-02-06T23:00:00.000Z'); // EST
    expect(easternToUtc('2027-04-18', 18, 0)).toBe('2027-04-18T22:00:00.000Z'); // EDT
  });
});

describe('one-off weekly specials', () => {
  it('a dated listing for one SmackDown applies to that night only', () => {
    const e = parseWatchSchedule('<li><span>SmackDown</span><span>Fridays at 8 ET/7 CT on</span></li><li><span>SmackDown</span><span>Friday Dec. 25 at 7 ET on</span></li>');
    expect(listingFor('SmackDown', '2026-12-25', e, 0)?.entry).toMatchObject({ hour: 19, recurring: false });
    expect(listingFor('SmackDown', '2026-12-18', e, 0)).toBeNull();
    expect(weeklySlot('smackdown', e)).toMatchObject({ hour: 20 }); // the weekly slot is unchanged
  });
});
