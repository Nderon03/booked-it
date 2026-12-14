/**
 * Reads WWE.com match-preview headlines ("A battles B", "A & B challenge Tag Team Champions C & D")
 * into matches. Same rule as the results reader: when in doubt it says "unknown" and a person
 * decides. Only headlines that match a known, unambiguous shape are added to a card automatically.
 */
import type { Side, Stipulation } from '../game/types.ts';
import { detectType } from '../game/matchTypes.ts';

export type Announcement =
  | { type: 'match'; sides: Side[]; stipulation: Stipulation; titleName: string | null; championSide: number | null; confident: boolean; kickoff?: boolean }
  | { type: 'entrants'; names: string[]; rumble: 'men' | 'women' | null }
  | { type: 'segment' }
  | { type: 'unknown'; reason: string };

/** The match type named in a headline or description — from the shared registry (matchTypes.ts). */
export function stipulationOf(text: string): Stipulation {
  return detectType(text);
}

const EVENTS = 'Elimination Chamber|Money in the Bank|Survivor Series|Royal Rumble|WarGames|Hell in a Cell|TLC|Extreme Rules|WrestleMania|SummerSlam|Crown Jewel|Night of Champions|Backlash';
/**
 * The match type: the headline says it; otherwise the write-up, leaving out sentences about the
 * past ("a breakout star at Elimination Chamber: Perth two years ago") and mentions of events.
 */
export function stipulationFor(headline: string, description = ''): Stipulation {
  const fromHeadline = detectType(headline);
  if (fromHeadline !== 'standard' || !description) return fromHeadline;
  const now = description
    .split(/(?<=[.!?])\s+/)
    .filter((x) => !/\b(ago|last (?:year|month|week|time)|previously|earlier this|back in|in 20\d\d|won|lost|defeated|captured|became)\b/i.test(x))
    .join(' ')
    .replace(new RegExp(`\\b(?:at|during|since|from|of|after|before|ahead of|until)\\s+(?:WWE\\s+|this year[’']s\\s+|last year[’']s\\s+)?(?:${EVENTS})\\b(?:\\s*(?::|in)\\s*[A-Z][\\w]+)?`, 'gi'), ' ')
    .replace(new RegExp(`\\b(?:${EVENTS})\\s*:\\s*[A-Z][\\w]+`, 'g'), ' ');
  return detectType(now);
}

// a name: 1–5 words, each starting with a capital/digit/#, allowing Bálor, B-Fab, 946, #DIY, R-Truth, Je'Von
const WORD = "(?:[A-Z0-9#\\u00C0-\\u00DE][\\p{L}0-9'’.\\-#]*|de|del|la|van|von|of|the)";
const NAME_RE = new RegExp(`^${WORD}(?: ${WORD}){0,4}$`, 'u');
const LOWER_FILLER = /^(de|del|la|van|von|of|the)$/;

export function isName(s: string): boolean {
  const t = s.trim();
  if (!t || t.length > 40 || !NAME_RE.test(t)) return false;
  const words = t.split(' ');
  if (LOWER_FILLER.test(words[0]) && words[0] !== 'the') return false;
  if (words.every((w) => LOWER_FILLER.test(w.toLowerCase()))) return false;
  // headline verbs that slipped through would make a nonsense "name"
  if (/\b(Battles?|Faces?|Takes?|Challenges?|Defends?|Returns?|Kicks?|Clash(?:es)?|Collides?|Joins?|Teams?|Meets?|Goes?|Squares?)\b/.test(t)) return false;
  return true;
}

/** Peels a title off a side: "WWE Women’s Tag Team Champions Michin & B-Fab" → title + "Michin & B-Fab". */
function stripChampion(raw: string): { side: string; title: string | null } {
  const m = raw.match(/^(?:the )?((?:undisputed |reigning |new )?(?:[\p{L}’'.\-]+ ){0,5}?(?:Champions?|Title ?holders?))\s+(.+)$/iu);
  if (!m) return { side: raw, title: null };
  const title = m[1].replace(/\b(Champions?|Title ?holders?)$/i, 'Championship').replace(/^(the|reigning|new)\s+/i, '').trim();
  return { side: m[2], title };
}

function cleanSide(raw: string): string {
  return raw
    .replace(/\s*[|–—-]\s*WWE$/i, '')
    .replace(/\s+(?:in|at|on|for|with|inside|during)\s+(?:a|an|the|this|tonight'?s?)\s+.*$/i, '') // "… in a Street Fight", "… at Survivor Series"
    .replace(/\s+(?:tonight|this week|next week|on Raw|on SmackDown)\b.*$/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
}

/** "A & B" / "A and B" → team; "The Usos" → one label. */
function toSide(raw: string): Side | null {
  // nicknames in quotes aren't part of the name: '"The Demon" Finn Bálor', 'Finn "The Prince" Bálor'
  const label = cleanSide(raw.replace(/["“”][^"“”]{1,30}["“”]\s*/g, '').replace(/\s+/g, ' '));
  if (!label) return null;
  const parts = label.split(/\s+(?:&|and)\s+/);
  if (!parts.every(isName)) return null;
  return { label: parts.length > 1 ? parts.join(' & ') : label, names: parts };
}

/** "A, B and C" → three singles sides (Triple Threat / Fatal 4-Way listings). */
function toMultiSides(raw: string): Side[] | null {
  const parts = cleanSide(raw).split(/,\s*(?:and\s+)?|\s+and\s+/);
  if (parts.length < 2 || !parts.every(isName)) return null;
  return parts.map((p) => ({ label: p, names: [p] }));
}

const SEGMENT = /\b(kicks? off|addresses|address|speaks|returns|to appear|appearance|contract signing|celebrat|party|press conference|promo|interview|sits down|confrontation|answers|responds|reveals|announces|update|exclusive|photos|video|watch|highlights|results|preview|recap|tickets|how to)\b/i;

/** Kickoff / pre-show matches happen before the main bell — the card must close when they start. */
export const KICKOFF = /\bkick-?off\b|\bpre-?show\b/i;

export function parseAnnouncement(headlineRaw: string, description = ''): Announcement {
  const a = parseAnnouncementInner(headlineRaw, description);
  if (a.type === 'match' && KICKOFF.test(`${headlineRaw} ${description}`) && !/\bkicks? off\b/i.test(headlineRaw)) return { ...a, kickoff: true };
  return a;
}

function parseAnnouncementInner(headlineRaw: string, description = ''): Announcement {
  const headline = headlineRaw.replace(/\s*\|\s*WWE\s*$/i, '').replace(/\s+/g, ' ').trim();
  const stip = stipulationFor(headline, description);

  // Royal Rumble entrants: "X declares for the 2027 Men’s Royal Rumble Match"
  const ent = headline.match(/^(.+?)\s+(?:declares?|declared|enters?|entered|is entering|are entering|confirmed|confirms?|set|will compete|will enter)\s+(?:for\s+|in\s+|into\s+)?(?:the\s+)?(?:\d{4}\s+)?(?:(men|women)[’']?s\s+)?royal rumble(?: match)?/i);
  if (ent) {
    const names = cleanSide(ent[1]).split(/,\s*(?:and\s+)?|\s+and\s+|\s+&\s+/);
    if (!names.every(isName)) return { type: 'unknown', reason: 'Royal Rumble entrant names unclear' };
    return { type: 'entrants', names, rumble: ent[2] ? (ent[2].toLowerCase() as 'men' | 'women') : null };
  }

  // "A challenge(s) [Title] Champion(s) B (for the title)"
  let m = headline.match(/^(.+?)\s+challenges?\s+(?:the\s+)?(.+?\bChampions?)\s+(.+?)(?:\s+for\s+(?:the\s+)?(?:titles?|gold|championships?|belts?))?$/i);
  if (m) {
    const challenger = toSide(m[1]);
    const champs = toSide(m[3]);
    const title = m[2].replace(/\bChampions?$/i, 'Championship').trim();
    if (challenger && champs) return { type: 'match', sides: [champs, challenger], stipulation: stip, titleName: title, championSide: 0, confident: true };
    return { type: 'unknown', reason: 'Title match names unclear' };
  }
  // "A challenges B for the X Championship"
  m = headline.match(/^(.+?)\s+challenges?\s+(.+?)\s+for\s+(?:the\s+)?(.+?(?:Championship|Title|Titles))$/i);
  if (m) {
    const challenger = toSide(m[1]);
    const champs = toSide(stripChampion(m[2]).side);
    if (challenger && champs) return { type: 'match', sides: [champs, challenger], stipulation: stip, titleName: m[3].replace(/\bTitles?$/i, 'Championship'), championSide: 0, confident: true };
    return { type: 'unknown', reason: 'Title match names unclear' };
  }
  // "A defends the X Championship against B"
  m = headline.match(/^(.+?)\s+(?:defends?|puts?)\s+(?:the\s+|his\s+|her\s+|their\s+)?(.+?(?:Championship|Title|Titles|Championships))(?:\s+on the line)?\s+(?:against|vs\.?|versus)\s+(.+)$/i);
  if (m) {
    const champ = toSide(stripChampion(m[1]).side);
    const challenger = toSide(m[3]);
    if (champ && challenger) return { type: 'match', sides: [champ, challenger], stipulation: stip, titleName: m[2].replace(/\bTitles?$/i, 'Championship'), championSide: 0, confident: true };
    return { type: 'unknown', reason: 'Title match names unclear' };
  }
  // tag teams: "A & B join forces against C & D"
  m = headline.match(/^(.+?)\s+(?:join forces|team up|teams up|unite|reunite)\s+(?:to take on|against|vs\.?|to face|to battle)\s+(.+)$/i);
  if (m) {
    const a = toSide(m[1]);
    const b = toSide(stripChampion(m[2]).side);
    if (a && b) return { type: 'match', sides: [a, b], stipulation: stip, titleName: null, championSide: null, confident: true };
    return { type: 'unknown', reason: 'Tag team names unclear' };
  }
  // multi-person: "A, B and C collide in a Triple Threat Match" / "Triple Threat: A vs. B vs. C"
  if (/triple threat|fatal (?:4|four)[- ]way|six-pack|multi-(?:man|woman)|money in the bank|elimination chamber|battle royal|gauntlet/i.test(headline)) {
    const list = headline.replace(/^.*?(?:match|threat|way|royal|chamber)\s*:\s*/i, '').replace(/\s+(?:collide|clash|battle|meet|face off|square off|compete|enter|vie|fight|will compete|are set)\b.*$/i, '');
    const sides = list.includes(' vs') ? list.split(/\s+vs\.?\s+/).map(toSide) : toMultiSides(list);
    if (sides && sides.length >= 3 && sides.every(Boolean)) return { type: 'match', sides: sides as Side[], stipulation: stip, titleName: null, championSide: null, confident: true };
    return { type: 'unknown', reason: 'Multi-person match names unclear' };
  }
  // singles / tag: "A battles B", "A vs. B", "A goes one-on-one with B", "A and B clash"
  m = headline.match(/^(?:[^:]+:\s+)?(.+?)\s+(?:vs\.?|versus|battles?|faces?|takes? on|squares? off (?:against|with)|goes one-on-one with|go one-on-one with|clash(?:es)? with|collides? with|meets?|tangles? with|locks? horns with|goes toe-to-toe with)\s+(.+)$/i);
  if (m) {
    const ca = stripChampion(m[1]);
    const cb = stripChampion(m[2]);
    const a = toSide(ca.side);
    const b = toSide(cb.side);
    if (a && b) {
      // "Champion A vs. B" / "A battles B in an Intercontinental Title Match": a title match
      const titled = m[2].match(/\s+(?:in|for)\s+(?:a|an|the)\s+(.+?)\s+(?:Title|Championship)\s+Match\b/i);
      const titleName = ca.title ?? cb.title ?? (titled ? `${titled[1].trim()} Championship` : null);
      let championSide: number | null = ca.title ? 0 : cb.title ? 1 : null;
      if (titleName && championSide === null) championSide = championIn(description, [a, b]);
      return { type: 'match', sides: [a, b], stipulation: stip, titleName, championSide, confident: true };
    }
    return { type: 'unknown', reason: 'Names unclear' };
  }
  m = headline.match(/^(.+?)\s+and\s+(.+?)\s+(?:clash|collide|square off|go one-on-one|meet|face off|do battle)\b/i);
  if (m) {
    const a = toSide(m[1]);
    const b = toSide(m[2]);
    if (a && b) return { type: 'match', sides: [a, b], stipulation: stip, titleName: null, championSide: null, confident: true };
  }
  if (SEGMENT.test(headline) || !/\bmatch\b|\bvs\b/i.test(headline)) return { type: 'segment' };
  return { type: 'unknown', reason: 'Headline shape not recognised' };
}

/** Which side the write-up calls the champion ("Intercontinental Champion Ethan Page will defend…"). */
function championIn(description: string, sides: Side[]): number | null {
  const hits = sides.map((sd, i) => (sd.names.some((n) => new RegExp(`\\bChampions?\\s+${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'iu').test(description)) ? i : -1)).filter((i) => i >= 0);
  return hits.length === 1 ? hits[0] : null;
}

/** "Don't miss … tonight at 8 ET/7 CT on USA." → { hour: 20, minute: 0 } (Eastern). */
export function startTimeET(description: string): { hour: number; minute: number; explicit: boolean } | null {
  // "tonight at 8 ET", or WWE's episode brief style "| 6 a.m. ET / 3 a.m. PT" (a.m./p.m. required there)
  const m = description.match(/\b(?:at|from)\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:ET|E\.T\.|Eastern)\b/i)
    ?? description.match(/(?:^|[|•]\s*)(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\s*(?:ET|E\.T\.|Eastern)\b/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  const ampm = (m[3] ?? '').toLowerCase();
  if (ampm.startsWith('a')) { if (hour === 12) hour = 0; } else if (hour < 12) hour += 12; // shows are evening unless "a.m." is said
  if (hour > 23 || minute > 59) return null;
  return { hour, minute, explicit: !!ampm };
}

/** When a card with Kickoff matches must close: the Kickoff start (default an hour before the bell). */
export const KICKOFF_LEAD_MINUTES = 60;
export function kickoffLock(startsAt: string, leadMinutes = KICKOFF_LEAD_MINUTES): string {
  return new Date(Date.parse(startsAt) - leadMinutes * 60_000).toISOString();
}
