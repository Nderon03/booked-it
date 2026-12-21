/**
 * Finding pages without anyone pasting links:
 *  - WWE.com show index → the next episode's match previews (/shows/raw/2026-11-30/<slug>)
 *  - WWE.com results page for a date (/shows/raw/2026-11-30/results)
 *  - news feeds (RSS) → that night's live-results article, and "spoilers"/"taping" articles
 * Pure parsing only; the Edge Function does the fetching.
 */

export interface PreviewLink {
  date: string; // YYYY-MM-DD as WWE.com writes it (US Eastern date)
  path: string;
  text: string;
}

const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;/g, '’')
    .replace(/&nbsp;/g, ' ');

/** Links like /shows/raw/2026-11-30/chelsea-green-battles-blake-monroe with their headline text. */
export function previewLinks(html: string, show: 'raw' | 'smackdown' | string): PreviewLink[] {
  const out = new Map<string, PreviewLink>();
  const re = new RegExp(`<a[^>]+href="((?:https://www\\.wwe\\.com)?/shows/${show}/(\\d{4}-\\d{2}-\\d{2})/([a-z0-9-]+))"[^>]*>([\\s\\S]*?)</a>`, 'gi');
  for (const m of html.matchAll(re)) {
    const path = m[1].replace('https://www.wwe.com', '');
    if (/\/results$/.test(path)) continue;
    const text = decode(m[4].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const prev = out.get(path);
    if (!prev || (!prev.text && text)) out.set(path, { date: m[2], path, text });
  }
  return [...out.values()];
}

/** <title> and description of a preview page. */
export function pageMeta(html: string): { title: string; description: string } {
  const t = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const d = html.match(/<meta[^>]+(?:name="description"|property="og:description")[^>]+content="([^"]*)"/i)?.[1] ?? '';
  return { title: decode(t).replace(/\s*\|\s*WWE\s*$/i, '').trim(), description: decode(d).trim() };
}

export interface FeedItem {
  title: string;
  link: string;
  published: string | null; // ISO
}

export function parseFeed(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi)) {
    const block = m[0];
    const title = decode((block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] ?? '').trim());
    const link = (block.match(/<link>([^<]+)<\/link>/i)?.[1] ?? block.match(/<link[^>]+href="([^"]+)"/i)?.[1] ?? '').trim();
    const pub = block.match(/<(?:pubDate|published|updated)>([^<]+)</i)?.[1];
    const t = pub ? Date.parse(pub) : NaN;
    if (title && link) items.push({ title, link, published: isNaN(t) ? null : new Date(t).toISOString() });
  }
  return items;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** Ways a headline writes the show's (US) date: 11/30/26, 11/30/2026, Nov. 30, November 30, 2026 … */
export function dateForms(isoDate: string): RegExp {
  const [y, mo, d] = isoDate.split('-').map(Number);
  const yy = String(y).slice(2);
  const month = MONTHS[mo - 1];
  const short = month.slice(0, 3);
  return new RegExp(
    `\\b0?${mo}/0?${d}/(?:${yy}|${y})\\b|\\b(?:${month}|${short}\\.?|${month.slice(0, 4)}\\.?)\\s+0?${d}(?:st|nd|rd|th)?\\b(?!\\d)`,
    'i',
  );
}

export interface ShowRef {
  kind: string; // raw | smackdown | ple
  title: string; // "Royal Rumble 2027"
  date: string; // US date YYYY-MM-DD
}

const kindWord = (s: ShowRef) =>
  s.kind === 'raw' ? /\braw\b/i : s.kind === 'smackdown' ? /\bsmack ?down\b/i : new RegExp(`\\b${s.title.replace(/\s*\d{4}$/, '').replace(/^(?:the|wwe)\s+/i, '').split(/\s+/).slice(0, 2).map((w) => w.replace(/[^\w]/g, '')).join('\\W+')}\\b`, 'i');

/** That night's results article in a feed ("WWE Raw Results 11/30/26 W/ Live Updates"). */
/**
 * Every results article for the show, at most one per site (so two sites can confirm each other).
 * Within a site, prefer the one that names the date. Up to `max` sites.
 */
export function findResultsArticles(items: FeedItem[], show: ShowRef, max = 6): FeedItem[] {
  const when = dateForms(show.date);
  const hits = items.filter((i) => kindWord(show).test(i.title) && /\bresults?\b|live updates|live coverage/i.test(i.title) && !/\bspoiler|taping|preview|predictions?|card\b|lineup/i.test(i.title) && (when.test(i.title) || sameShowDay(i.published, show.date)));
  const bySite = new Map<string, FeedItem>();
  for (const i of [...hits.filter((h) => when.test(h.title)), ...hits.filter((h) => !when.test(h.title))]) {
    let host = '';
    try { host = new URL(i.link).hostname.replace(/^www\./, ''); } catch { continue; }
    if (!bySite.has(host)) bySite.set(host, i);
  }
  return [...bySite.values()].slice(0, max);
}

export function findResultsArticle(items: FeedItem[], show: ShowRef): FeedItem | null {
  const when = dateForms(show.date);
  const hits = items.filter((i) => kindWord(show).test(i.title) && /\bresults?\b|live updates|live coverage/i.test(i.title) && !/\bspoiler|taping|preview|predictions?|card\b|lineup/i.test(i.title) && (when.test(i.title) || sameShowDay(i.published, show.date)));
  // prefer one that names the date explicitly
  return hits.find((i) => when.test(i.title)) ?? hits[0] ?? null;
}

/**
 * A spoilers / taping-results article for this show = results are already public, so lock now.
 * It must name the show's date, or (undated) have been published in the 6 days before the bell.
 */
export function findSpoilers(items: FeedItem[], show: ShowRef & { startsAt: string }): FeedItem | null {
  const when = dateForms(show.date);
  const start = Date.parse(show.startsAt);
  return items.find((i) => {
    // "taping" alone isn't enough ("... Ahead Of RAW And SmackDown Taping" is about a taping still to come):
    // it has to be a spoilers article or taping RESULTS, and nothing that says it hasn't happened yet.
    if (!kindWord(show).test(i.title)) return false;
    if (!/\bspoilers?\b|\b(?:taping|taped)\b.{0,40}\bresults?\b|\bresults?\b.{0,40}\b(?:taping|taped)\b/i.test(i.title)) return false;
    if (/\b(?:ahead of|before|upcoming|preview|will|set to|scheduled|plans?|expected)\b/i.test(i.title)) return false;
    if (when.test(i.title)) return true;
    const hasOtherDate = /\b\d{1,2}\/\d{1,2}\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b/i.test(i.title);
    const t = i.published ? Date.parse(i.published) : NaN;
    return !hasOtherDate && !isNaN(t) && t <= start && t >= start - 6 * 86400_000;
  }) ?? null;
}

/** Was the article published on the show's US date (or early the next morning UTC)? */
function sameShowDay(iso: string | null, usDate: string): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  const start = Date.parse(`${usDate}T12:00:00Z`);
  return t >= start && t <= start + 24 * 3600_000;
}

/** US Eastern calendar date of an instant (shows are dated in US time). */
export function easternDate(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  return parts; // en-CA formats as YYYY-MM-DD
}

/** Links one level under a page, e.g. a PLE's previews under "/shows/royalrumble/2027". */
export function linksUnder(html: string, basePath: string): { path: string; text: string }[] {
  const base = basePath.replace(/\/+$/, '');
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const out = new Map<string, { path: string; text: string }>();
  const re = new RegExp(`<a[^>]+href="((?:https://www\\.wwe\\.com)?${esc}/([a-z0-9-]+))"[^>]*>([\\s\\S]*?)</a>`, 'gi');
  for (const m of html.matchAll(re)) {
    const path = m[1].replace('https://www.wwe.com', '');
    if (/\/(results|tickets|watch|highlights|photos|videos?)$/.test(path)) continue;
    const text = decode(m[3].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const prev = out.get(path);
    if (!prev || (!prev.text && text)) out.set(path, { path, text });
  }
  return [...out.values()];
}

/**
 * WWE.com's newer event pages list the card on the page itself: "Quick Hits" jump links
 * (/shows/x/2026#full-detail-123) to "Full Details" cards, each with a title and a write-up.
 * Each card becomes an announcement: path = the jump link, text = its title, description = the
 * start of its write-up (enough for start times like "at 7 ET").
 */
export function inPageDetails(html: string, basePath: string): { path: string; text: string; description: string }[] {
  const base = basePath.replace(/\/+$/, '');
  const out: { path: string; text: string; description: string }[] = [];
  const parts = html.split(/<a\b[^>]*\bname="full-detail-/i).slice(1);
  for (const p of parts) {
    const id = p.match(/^(\d+)"/)?.[1];
    if (!id || out.some((o) => o.path.endsWith(`#full-detail-${id}`))) continue;
    const title = p.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1];
    if (!title) continue;
    const text = decode(title.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const rest = p.slice(p.indexOf(title) + title.length)
      .replace(/<(script|style|svg|picture)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<div class="block block-addtoany[\s\S]*?<\/span>/i, ' ');
    const description = decode(rest.replace(/<[^>]+>/g, ' ')).replace(/&nbsp;?/g, ' ').replace(/\s+/g, ' ')
      .replace(/^\s*(Share\s*)?(close\s*)?(facebook\s*)?(x\s*)?(threads\s*)?(email\s*)?/i, '').trim().slice(0, 600);
    if (text) out.push({ path: `${base}#full-detail-${id}`, text, description });
  }
  return out;
}

// ── WWE.com's "where to watch" listing (on every page) ──────────────────────────────────────
export interface WatchEntry {
  name: string; // "Royal Rumble", "Raw"
  weekday: number | null; // 0 = Sunday
  month: number | null; // 1–12 (one-off events)
  day: number | null;
  hour: number; // Eastern, 24h
  minute: number;
  recurring: boolean; // "Monday at 8 ET" / "Fridays at 8 ET" (weekly) vs "Saturday Feb. 6 at 6 ET"
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTH_ABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * "Royal Rumble ⏎ Saturday Feb. 6 at 6 ET / 3 PT on ⏎ ESPN", "Wrestlepalooza ⏎ Saturday Dec. 12 at
 * 6 a.m. ET", "Raw ⏎ Monday at 8 ET/5 PT on ⏎ Netflix". Hours without a.m./p.m. are evening, the
 * way WWE writes them; WWE always says "a.m." for morning shows.
 */
export function parseWatchSchedule(html: string): WatchEntry[] {
  const text = decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '\n'));
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out: WatchEntry[] = [];
  const seen = new Set<string>();
  const re = /^(Sundays?|Mondays?|Tuesdays?|Wednesdays?|Thursdays?|Fridays?|Saturdays?),?\s*(?:([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\s+)?at\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*ET\b/i;
  for (let i = 1; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (!m) continue;
    const name = lines[i - 1];
    if (!name || name.length > 40 || /\bat\b.*\bET\b/i.test(name)) continue;
    const weekday = WEEKDAYS.indexOf(m[1].toLowerCase().replace(/s$/, ''));
    const month = m[2] ? MONTH_ABBR.indexOf(m[2].slice(0, 3).toLowerCase()) + 1 : 0;
    let hour = Number(m[4]);
    const minute = Number(m[5] ?? 0);
    const ap = (m[6] ?? '').toLowerCase();
    if (ap.startsWith('a')) { if (hour === 12) hour = 0; } else if (hour < 12) hour += 12;
    if (hour > 23 || minute > 59 || (m[2] && month < 1)) continue;
    const entry: WatchEntry = { name, weekday, month: month || null, day: m[3] ? Number(m[3]) : null, hour, minute, recurring: !m[2] };
    const k = `${slugName(name)}|${entry.month}|${entry.day}`;
    if (!seen.has(k)) { seen.add(k); out.push(entry); }
  }
  return out;
}

export const slugName = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');

// ── Bleacher Report (no RSS): its wrestling page links each show's "Winners, Live Grades" article ──
export const BLEACHER_INDEX = 'https://bleacherreport.com/wrestling';

/** Candidate results articles for a weekly show, newest first as listed. */
export function bleacherCandidates(html: string, kind: string): string[] {
  const word = kind === 'smackdown' ? 'smackdown' : kind === 'raw' ? 'raw' : null;
  const re = /href="(\/articles\/\d+-[a-z0-9-]+)"/g;
  const out: string[] = [];
  for (const m of html.matchAll(re)) {
    const path = m[1];
    if (!/winners|results|grades/.test(path)) continue;
    if (word ? !new RegExp(`-wwe-${word}-`).test(path) : !/-wwe-/.test(path)) continue;
    const url = `https://bleacherreport.com${path}`;
    if (!out.includes(url)) out.push(url);
  }
  return out.slice(0, 4);
}

/** When an article says it was published (schema.org datePublished), if it says. */
export function publishedAt(html: string): string | null {
  return html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] ?? null;
}

/** Is that publish time this show's night (from 12h before the bell to a day after)? */
export function sameNight(published: string | null, startsAt: string): boolean {
  if (!published) return false;
  const t = Date.parse(published), s = Date.parse(startsAt);
  return t >= s - 12 * 3600_000 && t <= s + 30 * 3600_000;
}
