/**
 * BOOKED IT design tokens. Taken from the logo: ink black, belt red, title gold, canvas cream.
 * One dark theme (wrestling is watched at night); contrast checked for body text ≥ 4.5:1.
 */
const DARK = {
  bg: '#101116',
  surface: '#181920',
  surfaceAlt: '#20212A',
  raised: '#272834',
  border: 'rgba(244,238,227,0.08)',
  borderStrong: 'rgba(244,238,227,0.16)',

  text: '#F4EEE3',
  muted: '#A9A6AE',
  faint: '#85838F',

  primary: '#EE5E55', // belt red, as text and lines (fills use `fill`)
  primaryPressed: '#C93A32',
  primarySoft: 'rgba(229,72,63,0.14)',
  onPrimary: '#FFFFFF',

  gold: '#F2C14E', // title plate — the Lock, champions, #1
  goldSoft: 'rgba(242,193,78,0.14)',
  onGold: '#14151B',

  good: '#4CC38A',
  goodSoft: 'rgba(76,195,138,0.14)',
  bad: '#FF6B61',
  badSoft: 'rgba(255,107,97,0.12)',

  silver: '#C7CBD3',
  bronze: '#D2925A',

  // show brands: a stripe on cards, never a logo
  raw: '#E5483F',
  smackdown: '#4D86F7',
  ple: '#F2C14E',
  futures: '#A88BFA',
  tabBar: '#0B0C10',
  panel: '#0E0F14', // a poster
  panelDeep: '#07080B',
  glow: 'rgba(0,0,0,0.45)', // behind big titles
  fill: '#D63B32', // red behind white text (a shade deeper than red text, so both read)
};

/** Daylight: the same colours, deep enough to read on white. Contrast checked for body text ≥ 4.5:1. */
const LIGHT: typeof DARK = {
  bg: '#F6F3EE',
  surface: '#FFFFFF',
  surfaceAlt: '#EFEBE4',
  raised: '#E6E1D8',
  border: 'rgba(20,21,27,0.10)',
  borderStrong: 'rgba(20,21,27,0.20)',

  text: '#14151B',
  muted: '#55535C',
  faint: '#67656F',

  primary: '#B32A24',
  primaryPressed: '#96221D',
  primarySoft: 'rgba(196,48,42,0.10)',
  onPrimary: '#FFFFFF',

  gold: '#765400',
  goldSoft: 'rgba(138,98,0,0.12)',
  onGold: '#FFFFFF',

  good: '#0B7A3E',
  goodSoft: 'rgba(11,122,62,0.11)',
  bad: '#C62828',
  badSoft: 'rgba(198,40,40,0.10)',

  silver: '#5E6470',
  bronze: '#8A4F1E',

  raw: '#B32A24',
  smackdown: '#2459C9',
  ple: '#765400',
  futures: '#6B47C9',
  tabBar: '#FFFFFF',
  panel: '#FFFFFF',
  panelDeep: '#F1EDE6',
  glow: 'rgba(0,0,0,0)',
  fill: '#B32A24',
};

/** The live palette. Swapped in place by applyScheme, so `c.text` is always the current one. */
export const c = { ...DARK };

export const font = {
  display: 'BarlowCondensed_700Bold',
  displayHeavy: 'BarlowCondensed_800ExtraBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
};

export const space = (n: number) => n * 4;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };

export const brandColor = (kind: string) => (c as Record<string, string>)[kind] ?? c.muted;
/** a show's colour as a fill behind white text */
export const brandFill = (kind: string) => (kind === 'raw' ? c.fill : brandColor(kind));

// ── light and dark ────────────────────────────────────────────────────────────────────────
export type Scheme = 'dark' | 'light';
export type AppearancePref = 'system' | Scheme;
export const APPEARANCE_KEY = 'appearance';
export let scheme: Scheme = 'dark';
let version = 0;
export const schemeVersion = () => version;

/** Switch every colour to `s`. Screens re-read them when the app remounts (see ThemeRoot). */
export function applyScheme(s: Scheme): boolean {
  if (s === scheme) return false;
  scheme = s;
  Object.assign(c, s === 'light' ? LIGHT : DARK);
  version++;
  return true;
}

/** A stylesheet that is rebuilt when the scheme changes: `const st = themed(() => StyleSheet.create({...}))`. */
export function themed<T extends object>(make: () => T): T {
  let cache: T | null = null;
  let at = -1;
  return new Proxy({} as T, {
    get: (_t, k) => {
      if (at !== version || !cache) { cache = make(); at = version; }
      return (cache as Record<string | symbol, unknown>)[k];
    },
  });
}

/** What to use for a preference ('system' follows the phone). */
export const resolveScheme = (pref: AppearancePref | null | undefined, system: string | null | undefined): Scheme =>
  pref === 'light' || pref === 'dark' ? pref : pref === 'system' && system === 'light' ? 'light' : 'dark';

// on the web the choice is in localStorage, so the very first paint is already in the right colours
try {
  const g = globalThis as { localStorage?: Storage; matchMedia?: (q: string) => { matches: boolean } };
  const pref = g.localStorage?.getItem(APPEARANCE_KEY) as AppearancePref | null | undefined;
  applyScheme(resolveScheme(pref, g.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
} catch { /* dark it is */ }

// Panels drawn with see-through whites and blacks. In daylight they turn into see-through ink and
// frosted white. Call them while rendering.
/** text: white in the dark, ink in daylight (a touch stronger, to stay readable) */
export const fg = (a = 1) => (scheme === 'light' ? `rgba(20,21,27,${Math.min(1, +(a + 0.2).toFixed(2))})` : a >= 1 ? '#FFFFFF' : `rgba(255,255,255,${a})`);
/** a faint fill or border */
export const wash = (a: number) => (scheme === 'light' ? `rgba(20,21,27,${+(a * 0.7).toFixed(3)})` : `rgba(255,255,255,${a})`);
/** a dark glass panel; frosted white in daylight */
export const shade = (a: number) => (scheme === 'light' ? `rgba(255,255,255,${Math.min(0.92, +(a * 2.6).toFixed(2))})` : `rgba(0,0,0,${a})`);
