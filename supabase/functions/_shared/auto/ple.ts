/**
 * Spotting upcoming PLEs on WWE.com and keeping cards in step with WWE's changes.
 * Pure functions — the autopilot fetches the pages.
 */
import { slug } from '../game/templates.ts';
import type { Side, Stipulation } from '../game/types.ts';
import { slugName, type WatchEntry } from './discovery.ts';

/** Series that are weekly TV or other brands — never PLEs. */
const NOT_PLE = new Set(['raw', 'smackdown', 'wwenxt', 'nxt', 'aaa', 'wwe-evolve', 'evolve', 'wwemainevent', 'main-event', 'speed', 'wwe-speed', 'saturday-nights-main-event', 'snme', 'tribute-to-the-troops', 'archive']);

/** /shows index → PLE series slugs ("royalrumble", "survivor-series-wargames", …). */
export function pleSeries(showsIndexHtml: string): string[] {
  const slugs = [...showsIndexHtml.matchAll(/href="(?:https:\/\/www\.wwe\.com)?\/shows\/([a-z0-9-]+)"/g)].map((m) => m[1]);
  return [...new Set(slugs)].filter((s) => !NOT_PLE.has(s));
}

export interface PleFound {
  series: string;
  year: number;
  page: string; // /shows/royalrumble/2027
  date: string; // YYYY-MM-DD (US date)
  /** the exact start, when WWE's page gives one (<time datetime="2027-02-06T23:00:00+00:00">02/06</time>) */
  startsAt: string | null;
}

/**
 * A series page → its next event. Needs exactly one upcoming year link and exactly one short
 * "MM/DD" date on the page (WWE shows upcoming events that way; past ones get a full timestamp).
 * Anything ambiguous returns null — the admin can still add it by hand.
 */
export function upcomingFromSeriesPage(html: string, series: string, now: Date): PleFound | null {
  const thisYear = now.getUTCFullYear();
  const years = [...new Set([...html.matchAll(new RegExp(`href="(?:https://www\\.wwe\\.com)?/shows/${series}/(\\d{4})"`, 'g'))].map((m) => Number(m[1])))].filter((y) => y >= thisYear && y <= thisYear + 1);
  if (years.length === 0) return null;
  const year = Math.min(...years.filter((y) => y >= thisYear));
  const tags = [...html.matchAll(/<time([^>]*)>\s*(\d{1,2})\/(\d{1,2})\s*<\/time>/g)];
  const shorts = [...new Set(tags.map((m) => `${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`))];
  if (shorts.length !== 1) return null;
  const date = `${year}-${shorts[0]}`;
  const attr = tags[0][1].match(/datetime="([^"]+)"/)?.[1];
  const startsAt = attr && !isNaN(Date.parse(attr)) && Math.abs(Date.parse(attr) - Date.parse(`${date}T12:00:00Z`)) < 36 * 3600_000 ? new Date(Date.parse(attr)).toISOString() : null;
  const t = Date.parse(`${date}T12:00:00Z`);
  if (isNaN(t) || t < now.getTime() - 86400_000 || t > now.getTime() + 200 * 86400_000) return null;
  return { series, year, page: `/shows/${series}/${year}`, date, startsAt };
}

/** "Royal Rumble 2027 | WWE" → "Royal Rumble 2027" (falls back to a tidy series name). */
export function pleTitle(pageTitle: string, series: string, year: number): string {
  const t = pageTitle.replace(/\s*\|\s*WWE\s*$/i, '').trim();
  if (t && t.length <= 60 && /\d{4}/.test(t)) return t;
  const name = series.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).replace(/^Royalrumble$/, 'Royal Rumble');
  return `${name} ${year}`;
}

/** A Royal Rumble PLE gets its two Rumble matches up front; entrants arrive as WWE announces them. */
export function isRumbleSeries(series: string): boolean {
  return /royal-?rumble/.test(series);
}

// ── keeping a card in step with WWE ─────────────────────────────────────────────────────────
export interface CardMatch {
  id: string;
  key: string;
  sourceUrl: string | null;
  headline: string | null;
  missingSince: string | null;
  sides: Side[];
  stipulation: string;
  titleName: string | null;
}

export interface ParsedMatch {
  sides: Side[];
  stipulation: Stipulation;
  titleName: string | null;
  championSide: number | null;
}

export const MISSING_GRACE_MS = 45 * 60_000;

const sig = (sides: Side[]) => sides.map((s) => s.names.map(slug).sort().join('+')).sort().join(' vs ');

/** Did WWE change who's in the match, the stipulation or the title? */
export function matchChanged(m: Pick<CardMatch, 'sides' | 'stipulation' | 'titleName'>, p: ParsedMatch): boolean {
  return sig(m.sides) !== sig(p.sides) || m.stipulation !== p.stipulation || (m.titleName ?? null) !== (p.titleName ?? null);
}

export type Recheck =
  | { type: 'ok' }
  | { type: 'reappeared' }
  | { type: 'missing'; since: string }
  | { type: 'remove' }
  | { type: 'headline_changed'; headline: string };

/**
 * One card match vs. WWE.com's current previews. A missing preview only removes the match after
 * it has been gone for MISSING_GRACE_MS (and the page itself is clearly working).
 */
export function recheckMatch(m: CardMatch, links: { path: string; text: string }[], pageHealthy: boolean, now: Date): Recheck {
  if (!m.sourceUrl) return { type: 'ok' }; // added by hand — never touched
  // came from another site's lineup (e.g. Fightful): WWE.com not listing it proves nothing
  if (!/^https:\/\/www\.wwe\.com\//.test(m.sourceUrl)) return { type: 'ok' };
  const path = m.sourceUrl.replace(/^https:\/\/www\.wwe\.com/, '');
  const link = links.find((l) => l.path === path);
  if (link) {
    if (m.missingSince) return { type: 'reappeared' };
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (link.text && m.headline && norm(link.text) !== norm(m.headline)) return { type: 'headline_changed', headline: link.text };
    return { type: 'ok' };
  }
  if (!pageHealthy) return { type: 'ok' };
  if (!m.missingSince) return { type: 'missing', since: now.toISOString() };
  return now.getTime() - Date.parse(m.missingSince) >= MISSING_GRACE_MS ? { type: 'remove' } : { type: 'ok' };
}

/** A new announcement that shares people with a pulled match is its replacement (keeps the match key). */
export function replacementFor(p: ParsedMatch, card: CardMatch[]): CardMatch | null {
  const names = new Set(p.sides.flatMap((s) => s.names.map(slug)));
  const candidates = card.filter((m) => m.missingSince && m.sides.some((s) => s.names.some((n) => names.has(slug(n)))));
  return candidates.length === 1 ? candidates[0] : null;
}

// ── start times from WWE's own listings ────────────────────────────────────────────────────

/** The UTC instant of a wall-clock time in New York on a date (handles daylight saving). */
export function easternToUtc(date: string, hour: number, minute: number): string {
  const guess = Date.parse(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`);
  const offset = Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'UTC' })) - Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'America/New_York' }));
  return new Date(guess + offset).toISOString();
}

/** The listing entry for a PLE: same name (ignoring the year) and a date within a few days of ours. */
export function listingFor(title: string, usDate: string, entries: WatchEntry[], maxDays = 10): { entry: WatchEntry; date: string } | null {
  const want = slugName(title.replace(/\b(19|20)\d{2}\b/g, ''));
  const year = Number(usDate.slice(0, 4));
  for (const e of entries) {
    if (e.recurring || !e.month || !e.day) continue;
    const name = slugName(e.name);
    if (!(want.startsWith(name) || name.startsWith(want)) || name.length < 3) continue;
    for (const y of [year, year + 1, year - 1]) {
      const date = `${y}-${String(e.month).padStart(2, '0')}-${String(e.day).padStart(2, '0')}`;
      if (Math.abs(Date.parse(`${date}T12:00:00Z`) - Date.parse(`${usDate}T12:00:00Z`)) <= maxDays * 86400_000) return { entry: e, date };
    }
  }
  return null;
}

export type StartDecision =
  | { type: 'set'; startsAt: string; sources: string[] }
  | { type: 'conflict'; startsAt: string; sources: string[]; detail: string }
  | { type: 'unknown' };

/**
 * WWE's schedule listing and the series page timestamp. Both agree → set. One → set from it.
 * They disagree → use the EARLIER (picks closing early is the safe side) and flag it.
 */
export function decideStart(listing: { entry: WatchEntry; date: string } | null, seriesRaw: string | null): StartDecision {
  const seriesStartsAt = seriesRaw && !isNaN(Date.parse(seriesRaw)) ? new Date(Date.parse(seriesRaw)).toISOString() : null;
  const fromListing = listing ? easternToUtc(listing.date, listing.entry.hour, listing.entry.minute) : null;
  if (fromListing && seriesStartsAt) {
    if (Math.abs(Date.parse(fromListing) - Date.parse(seriesStartsAt)) <= 5 * 60_000) return { type: 'set', startsAt: fromListing, sources: ['WWE.com schedule', 'WWE.com event page'] };
    const earlier = Date.parse(fromListing) < Date.parse(seriesStartsAt) ? fromListing : seriesStartsAt;
    return { type: 'conflict', startsAt: earlier, sources: ['WWE.com schedule', 'WWE.com event page'], detail: `schedule says ${fromListing}, event page says ${seriesStartsAt}` };
  }
  if (fromListing) return { type: 'set', startsAt: fromListing, sources: ['WWE.com schedule'] };
  if (seriesStartsAt) return { type: 'set', startsAt: seriesStartsAt, sources: ['WWE.com event page'] };
  return { type: 'unknown' };
}

/** The weekly slot WWE lists for Raw / SmackDown ("Monday at 8 ET"). */
export function weeklySlot(kind: 'raw' | 'smackdown', entries: WatchEntry[]): WatchEntry | null {
  const want = kind === 'raw' ? 'raw' : 'smackdown';
  const hits = entries.filter((e) => e.recurring && slugName(e.name) === want && e.weekday !== null && e.weekday >= 0);
  return hits.length === 1 ? hits[0] : null;
}
