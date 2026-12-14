import { pleSeries, upcomingFromSeriesPage, pleTitle, recheckMatch, matchChanged, replacementFor, MISSING_GRACE_MS, type CardMatch } from '../ple.ts';

const NOW = new Date('2026-11-29T12:00:00Z');

describe('spotting PLEs on WWE.com', () => {
  it('lists PLE series from /shows, never weekly TV', () => {
    const html = ['aaa', 'raw', 'royalrumble', 'smackdown', 'survivor-series-wargames', 'wrestlepalooza', 'wwe-evolve', 'wwemainevent', 'wwenxt'].map((s) => `<a href="/shows/${s}">x</a>`).join('');
    expect(pleSeries(html)).toEqual(['royalrumble', 'survivor-series-wargames', 'wrestlepalooza']);
  });

  it('reads the next event from the series page (year link + the one short date)', () => {
    const html = `<a href="/shows/royalrumble/2024">2024</a><a href="/shows/royalrumble/2025">2025</a><a href="/shows/royalrumble/2027">2027</a>
      <time datetime="2026-01-31T19:00:00+00:00">31 January</time><time class="d">02/06</time>`;
    expect(upcomingFromSeriesPage(html, 'royalrumble', NOW)).toEqual({ series: 'royalrumble', year: 2027, page: '/shows/royalrumble/2027', date: '2027-02-06', startsAt: null });
  });

  it('gives up when it is not clear-cut', () => {
    const two = `<a href="/shows/x/2027">a</a><time>02/06</time><time>03/07</time>`;
    expect(upcomingFromSeriesPage(two, 'x', NOW)).toBeNull(); // two upcoming dates
    expect(upcomingFromSeriesPage(`<time>02/06</time>`, 'x', NOW)).toBeNull(); // no year page
    expect(upcomingFromSeriesPage(`<a href="/shows/x/2025">a</a><time>02/06</time>`, 'x', NOW)).toBeNull(); // only past years
    expect(upcomingFromSeriesPage(`<a href="/shows/x/2026">a</a><time>01/03</time>`, 'x', NOW)).toBeNull(); // already happened
  });

  it('names it from the page title', () => {
    expect(pleTitle('Royal Rumble 2027 | WWE', 'royalrumble', 2027)).toBe('Royal Rumble 2027');
    expect(pleTitle('WWE', 'survivor-series-wargames', 2027)).toBe('Survivor Series Wargames 2027');
  });
});

describe('keeping cards in step with WWE', () => {
  const m = (extra: Partial<CardMatch> = {}): CardMatch => ({
    id: 'm1', key: 'a-vs-b', sourceUrl: 'https://www.wwe.com/shows/raw/2026-11-30/a-battles-b', headline: 'Ace Hart battles Bo Malo', missingSince: null,
    sides: [{ label: 'Ace Hart', names: ['Ace Hart'] }, { label: 'Bo Malo', names: ['Bo Malo'] }], stipulation: 'standard', titleName: null, ...extra,
  });
  const links = [{ path: '/shows/raw/2026-11-30/a-battles-b', text: 'Ace Hart battles Bo Malo' }];

  it('nothing to do while the preview is there and unchanged', () => {
    expect(recheckMatch(m(), links, true, NOW)).toEqual({ type: 'ok' });
  });
  it('a missing preview is only removed after the grace period, and only if the page works', () => {
    expect(recheckMatch(m(), [], true, NOW)).toEqual({ type: 'missing', since: NOW.toISOString() });
    expect(recheckMatch(m(), [], false, NOW)).toEqual({ type: 'ok' }); // WWE.com hiccup: do nothing
    const since = new Date(NOW.getTime() - MISSING_GRACE_MS + 60_000).toISOString();
    expect(recheckMatch(m({ missingSince: since }), [], true, NOW)).toEqual({ type: 'ok' });
    const longAgo = new Date(NOW.getTime() - MISSING_GRACE_MS).toISOString();
    expect(recheckMatch(m({ missingSince: longAgo }), [], true, NOW)).toEqual({ type: 'remove' });
    expect(recheckMatch(m({ missingSince: longAgo }), links, true, NOW)).toEqual({ type: 'reappeared' });
  });
  it('a changed headline is re-read; matches added by hand are never touched', () => {
    expect(recheckMatch(m(), [{ path: links[0].path, text: 'Ace Hart battles Cy Moss' }], true, NOW)).toEqual({ type: 'headline_changed', headline: 'Ace Hart battles Cy Moss' });
    expect(recheckMatch(m({ sourceUrl: null }), [], true, NOW)).toEqual({ type: 'ok' });
    // taken from another site's lineup (Fightful): WWE.com not listing it is not a reason to remove it
    const fightful = 'https://www.fightful.com/wrestling/wwe-raw-preview-12-14/#ace-hart-vs-bo-malo';
    expect(recheckMatch(m({ sourceUrl: fightful }), links, true, NOW)).toEqual({ type: 'ok' });
    expect(recheckMatch(m({ sourceUrl: fightful, missingSince: '2026-01-01T00:00:00Z' }), links, true, NOW)).toEqual({ type: 'ok' });
  });
  it('knows when a match really changed', () => {
    const p = { sides: m().sides, stipulation: 'standard' as const, titleName: null, championSide: null };
    expect(matchChanged(m(), p)).toBe(false);
    expect(matchChanged(m(), { ...p, sides: [p.sides[1], p.sides[0]] })).toBe(false); // order doesn't matter
    expect(matchChanged(m(), { ...p, sides: [p.sides[0], { label: 'Cy Moss', names: ['Cy Moss'] }] })).toBe(true);
    expect(matchChanged(m(), { ...p, stipulation: 'ladder' })).toBe(true);
  });
  it('a new announcement replaces a pulled match it shares someone with', () => {
    const pulled = m({ missingSince: NOW.toISOString() });
    const p = { sides: [{ label: 'Ace Hart', names: ['Ace Hart'] }, { label: 'Cy Moss', names: ['Cy Moss'] }], stipulation: 'standard' as const, titleName: null, championSide: null };
    expect(replacementFor(p, [pulled])?.id).toBe('m1');
    expect(replacementFor(p, [m()])).toBeNull(); // the old one is still advertised → admin decides
  });
});
