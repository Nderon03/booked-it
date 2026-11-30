/**
 * Backup source for weekly cards: Fightful's "WWE Raw/SmackDown Preview, Start Time, How To Watch"
 * articles, which list the announced lineup one line each:
 *   "Chad Gable vs. Big Cass"
 *   "WWE Women’s Intercontinental Championship: IYO SKY (c) vs Sol Ruca"
 *   "WWE World Tag Team Championships: Je’Von Evans & Penta (c) vs. Los Americanos (Bravo Americano & Rayo Americano)"
 *   "Roman Reigns to appear"
 * Used only when WWE.com has no previews for the show (e.g. its page is blocked or late).
 * Same rule as everywhere else: a line that isn't clearly a match goes to the admin, not the card.
 */
import type { Side } from '../game/types.ts';
import { detectType } from '../game/matchTypes.ts';
import { isName, type Announcement } from './announcements.ts';

export const FIGHTFUL_INDEX = 'https://www.fightful.com/wrestling';

/** The preview article for a show on a date (ISO yyyy-mm-dd), from Fightful's wrestling index. */
export function findLineupPreview(indexHtml: string, kind: 'raw' | 'smackdown' | string, isoDate: string): string | null {
  const [, mm, dd] = isoDate.split('-');
  const re = new RegExp(`href="((?:https://www\\.fightful\\.com)?/wrestling/wwe-${kind}-preview[^"#?]*?-${mm}-${dd}/?)"`, 'i');
  const m = indexHtml.match(re);
  if (!m) return null;
  return m[1].startsWith('http') ? m[1] : `https://www.fightful.com${m[1]}`;
}

const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&rsquo;/g, '’').replace(/&lsquo;/g, '‘');

/** The lines under the "Lineup" heading (stops at the first line that isn't a lineup entry). */
export function extractLineup(html: string): string[] {
  const body = (html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html).replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  const lines = decode(body.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d|div|strong)>/gi, '\n').replace(/<[^>]+>/g, ''))
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const start = lines.findIndex((l) => /^(announced )?(lineup|card)( so far)?:?$/i.test(l));
  if (start < 0) return [];
  const out: string[] = [];
  for (const l of lines.slice(start + 1)) {
    if (/\bvs\.?\s|\bto appear\b|\bwill (appear|speak|address|be there|kick off)|\bsegment\b|\bpromo\b|\bin action\b|\bcontract signing\b|\bface[- ]to[- ]face\b/i.test(l) && l.length < 180) out.push(l);
    else if (out.length) break;
  }
  return out;
}

/** "Los Americanos (Bravo Americano & Rayo Americano)" → label + members; "A & B" → team. */
function lineupSide(raw: string): { side: Side | null; champ: boolean } {
  let t = raw.trim().replace(/[.!]+$/, '');
  const champ = /\((?:c|champions?)\)/i.test(t);
  t = t.replace(/\s*\((?:c|champions?)\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
  const team = t.match(/^(.+?)\s*\((.+)\)$/);
  if (team) {
    const names = team[2].split(/\s*(?:&|,|\band\b)\s*/).filter(Boolean);
    if (isName(team[1]) && names.every(isName)) return { side: { label: team[1], names }, champ };
    return { side: null, champ };
  }
  const parts = t.split(/\s+(?:&|and)\s+/);
  if (!parts.every(isName)) return { side: null, champ };
  return { side: { label: parts.join(' & '), names: parts }, champ };
}

export function parseLineupLine(lineRaw: string): Announcement {
  const line = lineRaw.replace(/\s+/g, ' ').trim();
  if (!/\bvs\.?\s/i.test(line)) return /\bto appear\b|\bwill (appear|speak|address|be there|kick off)|\bsegment\b|\bpromo\b|\bcontract signing\b|\bface[- ]to[- ]face\b/i.test(line) ? { type: 'segment' } : { type: 'unknown', reason: 'Lineup line not recognised' };
  const colon = line.match(/^([^:]{3,80}):\s+(.+)$/);
  const prefix = colon ? colon[1] : '';
  const rest = colon ? colon[2] : line;
  const sides = rest.split(/\s+vs\.?\s+/i).map(lineupSide);
  if (sides.length < 2 || sides.some((s) => !s.side)) return { type: 'unknown', reason: 'Names unclear' };
  const title = /championships?|titles?/i.test(prefix) ? prefix.replace(/Championships$/i, 'Championship').replace(/Titles?$/i, 'Championship').trim() : null;
  const champIdx = sides.findIndex((s) => s.champ);
  let ordered = sides.map((s) => s.side as Side);
  let championSide: number | null = null;
  if (title && champIdx >= 0) {
    ordered = [ordered[champIdx], ...ordered.filter((_, i) => i !== champIdx)]; // champion first, like WWE previews
    championSide = 0;
  }
  return { type: 'match', sides: ordered, stipulation: detectType(line), titleName: title, championSide, confident: true };
}
