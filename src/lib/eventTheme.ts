/**
 * Event looks for premium live events: each big show gets its own colour scheme, and the biggest
 * get more glamour. Colours and shapes only (never a logo), picked from the show's title.
 * Pure; see __tests__/eventTheme.test.ts.
 *
 *  mega  — WrestleMania: its own colours, gold frame, starburst, animated shine + fireworks
 *  major — the rest of the big four: own colours, light beams, animated shine
 *  ple   — every other premium live event: own colours
 */
import type { Show } from './types';

export type Prestige = 'mega' | 'major' | 'ple';
export interface EventTheme { key: string; prestige: Prestige; colors: [string, string]; accent: string; tag: string }

const THEMES: { match: RegExp; theme: EventTheme }[] = [
  { match: /wrestlemania/i, theme: { key: 'wrestlemania', prestige: 'mega', colors: ['#6B2FB8', '#140A33'], accent: '#F2C14E', tag: 'The Grandest Stage' } },
  { match: /royal rumble/i, theme: { key: 'rumble', prestige: 'major', colors: ['#1F5FD1', '#081633'], accent: '#D8DEE9', tag: '30 enter. 1 wins.' } },
  { match: /summerslam/i, theme: { key: 'summerslam', prestige: 'major', colors: ['#FF7A2F', '#5A1240'], accent: '#FFD23F', tag: 'The biggest party of the summer' } },
  { match: /survivor series/i, theme: { key: 'survivor', prestige: 'major', colors: ['#3BA7E0', '#0B2140'], accent: '#E8F6FF', tag: 'Team against team' } },
  { match: /money in the bank/i, theme: { key: 'mitb', prestige: 'ple', colors: ['#1F9E5A', '#06261A'], accent: '#F2C14E', tag: 'Climb for the briefcase' } },
  { match: /elimination chamber/i, theme: { key: 'chamber', prestige: 'ple', colors: ['#5D6B80', '#0E141C'], accent: '#29C7C7', tag: 'Inside the Chamber' } },
  { match: /night of champions|king (and|&) queen/i, theme: { key: 'champions', prestige: 'ple', colors: ['#B3242B', '#2A0608'], accent: '#F2C14E', tag: 'Crowns on the line' } },
  { match: /crown jewel/i, theme: { key: 'crownjewel', prestige: 'ple', colors: ['#C9A227', '#1A1405'], accent: '#FFF1B8', tag: 'A night of champions' } },
  { match: /saturday night'?s main event/i, theme: { key: 'snme', prestige: 'ple', colors: ['#FF3EA5', '#1A1A6E'], accent: '#7FE7FF', tag: 'Live on a Saturday night' } },
  { match: /backlash/i, theme: { key: 'backlash', prestige: 'ple', colors: ['#D9362B', '#120606'], accent: '#FFFFFF', tag: 'Payback time' } },
  { match: /bad blood|hell in a cell/i, theme: { key: 'cell', prestige: 'ple', colors: ['#8E1B1B', '#0B0303'], accent: '#FF6B61', tag: 'Inside the Cell' } },
];

/** Any other premium live event still looks the part: title gold. */
const DEFAULT_PLE: EventTheme = { key: 'ple', prestige: 'ple', colors: ['#C99A2E', '#1A1205'], accent: '#F2C14E', tag: 'Premium Live Event' };

export function eventTheme(show: Pick<Show, 'kind' | 'title'>): EventTheme | null {
  if (show.kind !== 'ple') return null;
  return THEMES.find((t) => t.match.test(show.title))?.theme ?? DEFAULT_PLE;
}
