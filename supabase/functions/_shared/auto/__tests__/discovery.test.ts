import { bleacherCandidates, publishedAt, sameNight, findResultsArticles, previewLinks, pageMeta, parseFeed, findResultsArticle, findSpoilers, dateForms, easternDate } from '../discovery.ts';

describe('WWE.com show index', () => {
  it('finds the next episode’s preview links (not results), with their headlines', () => {
    const html = `
      <a href="/shows/smackdown/2026-11-27/cm-punk"><img></a>
      <a href="/shows/smackdown/2026-11-27/cm-punk"><span>CM Punch kicks off SmackDown</span></a>
      <a href="/shows/smackdown/2026-11-27/chelsea-green-battles-blake-monroe">Chloe Grey battles Blair Monroe</a>
      <a href="/shows/smackdown/2026-11-27/results">SmackDown results: Nov. 27, 2026</a>
      <a href="/shows/raw/2026-11-30/other">Not this show</a>`;
    expect(previewLinks(html, 'smackdown')).toEqual([
      { date: '2026-11-27', path: '/shows/smackdown/2026-11-27/cm-punk', text: 'CM Punch kicks off SmackDown' },
      { date: '2026-11-27', path: '/shows/smackdown/2026-11-27/chelsea-green-battles-blake-monroe', text: 'Chloe Grey battles Blair Monroe' },
    ]);
  });
  it('reads a preview page’s title and description', () => {
    expect(pageMeta('<title>A battles B | WWE</title><meta name="description" content="Tonight at 8 ET&#039;s big one">')).toEqual({ title: 'A battles B', description: 'Tonight at 8 ET\'s big one' });
  });
});

describe('news feeds', () => {
  const xml = `<rss><channel>
    <item><title>WWE Raw Results 11/30/26 W/ Live Updates</title><link>https://site/raw-1130</link><pubDate>Tue, 01 Dec 2026 01:00:00 +0000</pubDate></item>
    <item><title><![CDATA[WWE Raw Results 11/23/26 W/ Live Updates]]></title><link>https://site/raw-1123</link><pubDate>Tue, 24 Nov 2026 01:00:00 +0000</pubDate></item>
    <item><title>WWE SmackDown Spoilers: Taped Results For December 4</title><link>https://site/sd-spoilers</link><pubDate>Sat, 28 Nov 2026 23:00:00 +0000</pubDate></item>
    <item><title>WWE Raw Preview: Card For 11/30/26</title><link>https://site/raw-preview</link><pubDate>Mon, 30 Nov 2026 12:00:00 +0000</pubDate></item>
  </channel></rss>`;
  const items = parseFeed(xml);

  it('parses RSS items incl. CDATA', () => {
    expect(items).toHaveLength(4);
    expect(items[1].title).toBe('WWE Raw Results 11/23/26 W/ Live Updates');
  });
  it('finds that night’s results article — not last week’s, not a preview', () => {
    expect(findResultsArticle(items, { kind: 'raw', title: 'Raw — Mon 30 Nov', date: '2026-11-30' })?.link).toBe('https://site/raw-1130');
    expect(findResultsArticle(items, { kind: 'raw', title: 'Raw — Mon 7 Dec', date: '2026-12-07' })).toBeNull();
  });
  it('spots a taped show’s spoilers before it airs', () => {
    expect(findSpoilers(items, { kind: 'smackdown', title: 'SmackDown', date: '2026-12-04', startsAt: '2026-12-05T01:00:00Z' })?.link).toBe('https://site/sd-spoilers');
    expect(findSpoilers(items, { kind: 'smackdown', title: 'SmackDown', date: '2026-12-11', startsAt: '2026-12-12T01:00:00Z' })).toBeNull();
  });
  it('does not lock on a story that merely mentions an upcoming taping', () => {
    const raw = { kind: 'raw' as const, title: 'Raw — Mon 21 Dec', date: '2026-12-21', startsAt: '2026-12-22T01:00:00Z' };
    const feed = (t: string) => [{ title: t, link: 'https://site/x', published: '2026-12-21T14:52:33Z' }];
    expect(findSpoilers(feed('Paige Shares Belief That Her Hotel Room Is Haunted Ahead Of RAW And SmackDown Taping'), raw)).toBeNull();
    expect(findSpoilers(feed('WWE Raw Taping Set For Tonight'), raw)).toBeNull();
    expect(findSpoilers(feed('WWE Raw Taping Results For 12/21/26 (Spoilers)'), raw)?.link).toBe('https://site/x');
    expect(findSpoilers(feed('Spoilers: WWE Raw Taped Results'), raw)?.link).toBe('https://site/x');
  });
  it('PLE results by event name', () => {
    const ple = parseFeed('<rss><item><title>WWE Royal Rumble 2027 Results: Live Updates</title><link>https://site/rr</link><pubDate>Sun, 07 Feb 2027 01:30:00 +0000</pubDate></item></rss>');
    expect(findResultsArticle(ple, { kind: 'ple', title: 'Royal Rumble 2027', date: '2027-02-06' })?.link).toBe('https://site/rr');
  });
});

describe('dates', () => {
  it('matches the ways a show date is written', () => {
    const re = dateForms('2026-11-06');
    for (const s of ['11/6/26', '11/06/2026', 'Nov. 6', 'November 6, 2026', 'Nov 6th']) expect(re.test(s)).toBe(true);
    for (const s of ['11/16/26', 'November 16', 'Nov 60']) expect(re.test(s)).toBe(false);
  });
  it('dates a show by US Eastern time', () => {
    expect(easternDate('2026-12-01T01:00:00Z')).toBe('2026-11-30'); // Monday 8pm ET is Tuesday 01:00 UTC
  });
});

describe('results from more than one site', () => {
  const items = [
    { title: 'WWE Raw Results (11/30/2026): Roman Reigns Appears, Iyo Sky vs. Sol Ruca', link: 'https://www.fightful.com/wrestling-news/wwe-raw-results-11-30-2026', published: '2026-12-01T00:35:00Z' },
    { title: 'WWE Raw Results 11/30/26 W/ Live Updates: 946 Demolish Roman Reigns', link: 'https://www.wrestlinginc.com/2330765/wwe-raw-november-30-2026-results/', published: '2026-12-01T01:00:00Z' },
    { title: 'IYO SKY Defeats Sol Ruca, Retains WWE Women’s Intercontinental Title On Raw', link: 'https://www.wrestlinginc.com/2331821/x/', published: '2026-12-01T03:00:00Z' },
    { title: 'WWE Raw Results (11/23/2026)', link: 'https://www.fightful.com/old', published: '2026-11-24T00:35:00Z' },
  ];
  it('finds one article per site for the show (so two sites can agree)', () => {
    const found = findResultsArticles(items as never, { kind: 'raw', title: 'Raw — Mon 30 Nov', date: '2026-11-30' } as never);
    expect(found.map((f) => f.link)).toEqual(['https://www.fightful.com/wrestling-news/wwe-raw-results-11-30-2026', 'https://www.wrestlinginc.com/2330765/wwe-raw-november-30-2026-results/']);
  });
});

describe('special events whose name starts with "The"', () => {
  it('match results headlines that leave out "The"', () => {
    const items = [
      { title: 'WWE John Cena Classic Results (12/14/2026): Cody Rhodes vs. Zilla Fatu', link: 'https://www.wrestlinginc.com/1/wwe-john-cena-classic-results/', published: '2026-12-15T04:10:00Z' },
      { title: 'The John Cena Classic preview and predictions', link: 'https://x.com/preview', published: '2026-12-14T12:00:00Z' },
    ];
    const found = findResultsArticles(items as never, { kind: 'ple', title: 'The John Cena Classic 2026', date: '2026-12-14' } as never);
    expect(found.map((f) => f.link)).toEqual(['https://www.wrestlinginc.com/1/wwe-john-cena-classic-results/']);
  });
});

describe('Bleacher Report', () => {
  const html = `<a href="/articles/25535770-wwe-smackdown-winners-live-grades-reaction-and-highlights-november-20">x</a>
    <a href="/articles/25539761-wwe-raw-winners-live-grades-reaction-and-highlights-after-survivor-series-wargames-2026">x</a>
    <a href="/articles/25537123-cody-rhodes-vs-cm-punk-will-be-epic-more-raw-fallout">x</a>`;
  it('finds the show-night article and checks its date', () => {
    expect(bleacherCandidates(html, 'raw')).toEqual(['https://bleacherreport.com/articles/25539761-wwe-raw-winners-live-grades-reaction-and-highlights-after-survivor-series-wargames-2026']);
    expect(bleacherCandidates(html, 'smackdown')).toHaveLength(1);
    expect(publishedAt('<script>{"datePublished":"2026-12-01T01:00:00.000Z"}</script>')).toBe('2026-12-01T01:00:00.000Z');
    expect(sameNight('2026-12-01T01:00:00.000Z', '2026-12-01T01:00:00Z')).toBe(true);
    expect(sameNight('2026-11-24T01:00:00.000Z', '2026-12-01T01:00:00Z')).toBe(false); // last week's
  });
});
