/**
 * BOOKED IT design tokens. Taken from the logo: ink black, belt red, title gold, canvas cream.
 * One dark theme (wrestling is watched at night); contrast checked for body text ≥ 4.5:1.
 */
export const c = {
  bg: '#101116',
  surface: '#181920',
  surfaceAlt: '#20212A',
  raised: '#272834',
  border: 'rgba(244,238,227,0.08)',
  borderStrong: 'rgba(244,238,227,0.16)',

  text: '#F4EEE3',
  muted: '#A9A6AE',
  faint: '#76747E',

  primary: '#E5483F', // belt red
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
};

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
