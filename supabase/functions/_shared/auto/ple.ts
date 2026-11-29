/**
 * Spotting upcoming PLEs on WWE.com and keeping cards in step with WWE's changes.
 * Pure functions — the autopilot fetches the pages.
 */
import { slug } from '../game/templates.ts';
import type { Side, Stipulation } from '../game/types.ts';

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
  const shorts = [...new Set([...html.matchAll(/<time[^>]*>\s*(\d{1,2})\/(\d{1,2})\s*<\/time>/g)].map((m) => `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`))];
  if (shorts.length !== 1) return null;
  const date = `${year}-${shorts[0]}`;
  const t = Date.parse(`${date}T12:00:00Z`);
  if (isNaN(t) || t < now.getTime() - 86400_000 || t > now.getTime() + 200 * 86400_000) return null;
  return { series, year, page: `/shows/${series}/${year}`, date };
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
