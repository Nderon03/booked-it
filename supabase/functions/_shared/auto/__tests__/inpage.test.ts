import { readFileSync } from 'fs';
import { join } from 'path';
import { inPageDetails } from '../discovery.ts';
import { parseAnnouncement, stipulationFor } from '../announcements.ts';

// WWE.com's Wrestlepalooza 2026 page (trimmed): the card is listed on the page itself
const html = readFileSync(join(__dirname, 'fixtures-ple-inpage.html'), 'utf8');

describe('event pages that list the card on the page', () => {
  const items = inPageDetails(html, '/shows/wrestlepalooza/2026');
  it('finds every card, with its title and write-up', () => {
    expect(items.map((i) => i.text)).toEqual([
      'Undisputed WWE Champion Sami Zayn vs. Kevin Owens',
      'WWE Women’s Champion Tiffany Stratton vs. Chelsea Green'.replace('’', "'"),
      'Ethan Page battles Chad Gable in an Intercontinental Title Match',
      '"The Demon" Finn Bálor vs. Gunther',
      'Seth Rollins & CM Punk vs. The 946',
      'Individual tickets for Wrestlepalooza: Perth, SmackDown & Raw on sale Wednesday, Sept. 30',
      'Things to do in Perth, Western Australia',
    ]);
    expect(items[0].path).toBe('/shows/wrestlepalooza/2026#full-detail-50012964');
    expect(items[0].description).toMatch(/^There's no shortage of history/);
  });
  it('the five matches are read as matches, with titles and champions; tickets and travel are not', () => {
    const parsed = items.map((i) => parseAnnouncement(i.text, i.description)) as any[];
    expect(parsed.slice(0, 5).map((a) => [a.type, a.confident, a.sides.map((sd: any) => sd.label), a.titleName, a.championSide])).toEqual([
      ['match', true, ['Sami Zayn', 'Kevin Owens'], 'Undisputed WWE Championship', 0],
      ['match', true, ['Tiffany Stratton', 'Chelsea Green'], "WWE Women's Championship", 0],
      ['match', true, ['Ethan Page', 'Chad Gable'], 'Intercontinental Championship', 0],
      ['match', true, ['Finn B\u00e1lor', 'Gunther'], null, null],
      ['match', true, ['Seth Rollins & CM Punk', 'The 946'], null, null],
    ]);
    for (const a of parsed.slice(5)) expect(a.type).toBe('segment');
    // the Stratton write-up mentions "Elimination Chamber: Perth two years ago": still a normal match
    expect(parsed.slice(0, 5).map((a) => a.stipulation)).toEqual(['standard', 'standard', 'standard', 'standard', 'standard']);
  });
  it('a write-up only sets the match type when it talks about this match', () => {
    expect(stipulationFor('A vs. B', 'An unsanctioned No Holds Barred Match.')).toBe('no_dq');
    expect(stipulationFor('A vs. B', 'It will be a Ladder Match.')).toBe('ladder');
    expect(stipulationFor('A vs. B', 'A won the Elimination Chamber last year. Now they meet one on one.')).toBe('standard');
    expect(stipulationFor('A vs. B', 'Fresh off her win at Money in the Bank, A wants more.')).toBe('standard');
    expect(stipulationFor('A vs. B in a Steel Cage', 'Ten years ago they fought in a Ladder Match.')).toBe('cage');
  });
  it('a page without the layout gives nothing', () => {
    expect(inPageDetails('<a href="/shows/x/2026/a-vs-b">A vs B</a>', '/shows/x/2026')).toEqual([]);
  });
});
