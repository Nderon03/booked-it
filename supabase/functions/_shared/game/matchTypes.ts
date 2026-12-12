/**
 * Every match type the app knows, in one place: its name, how WWE writes it, and which questions
 * it asks. Add a type here and the card builder, the announcement reader and the admin screen all
 * pick it up.
 */
import type { Stipulation } from './types.ts';

export type Extra = 'first_eliminated' | 'most_eliminations' | 'iron_man' | 'sole_survivor' | 'fall';

export interface MatchType {
  key: Stipulation;
  label: string;
  /** how announcements name it (most specific types first in MATCH_TYPES) */
  detect: RegExp;
  /** finish options, or null when the type has only one way to win (ladder, I Quit, battle royal…) */
  finish: 'standard' | 'no_dq' | 'cage' | 'pin_sub' | null;
  /** can it end with no winner (draw / no contest)? */
  noWinner: boolean;
  /** extra questions this type always asks */
  extras: Extra[];
  /** person-based questions get a "surprise / someone else" option (entrants can be unannounced) */
  surprise: boolean;
  /** the Royal Rumble's own full pack */
  rumblePack?: boolean;
  hint: string;
}

export const MATCH_TYPES: MatchType[] = [
  { key: 'rumble', label: 'Royal Rumble', detect: /\broyal rumble match\b|\bmen[’']?s royal rumble\b|\bwomen[’']?s royal rumble\b/i, finish: null, noWinner: false, extras: [], surprise: true, rumblePack: true, hint: 'Winner, first out, Iron Man, most eliminations, #1 & #30, winner’s number, surprises' },
  { key: 'mitb_ladder', label: 'Money in the Bank ladder', detect: /\bmoney in the bank (?:ladder )?match\b/i, finish: null, noWinner: false, extras: [], surprise: false, hint: 'Who grabs the briefcase' },
  { key: 'elimination_chamber', label: 'Elimination Chamber', detect: /\belimination chamber(?: match)?\b/i, finish: null, noWinner: false, extras: ['first_eliminated', 'most_eliminations'], surprise: false, hint: 'Winner, first eliminated, most eliminations' },
  { key: 'survivor_series', label: 'Survivor Series elimination (teams)', detect: /\btraditional survivor series\b|\bsurvivor series elimination match\b|\b5-on-5\b|\bfive-on-five\b/i, finish: null, noWinner: false, extras: ['first_eliminated', 'sole_survivor'], surprise: false, hint: 'Winning team, first eliminated, sole survivor' },
  { key: 'wargames', label: 'WarGames', detect: /\bwargames(?: match)?\b/i, finish: null, noWinner: false, extras: ['fall'], surprise: false, hint: 'Winning team, who gets the winning pin/submission' },
  { key: 'battle_royal', label: 'Battle royal', detect: /\bbattle royal\b/i, finish: null, noWinner: false, extras: ['first_eliminated', 'most_eliminations'], surprise: true, hint: 'Winner, first eliminated, most eliminations' },
  { key: 'gauntlet', label: 'Gauntlet', detect: /\bgauntlet(?: match)?\b/i, finish: null, noWinner: false, extras: ['most_eliminations'], surprise: false, hint: 'Winner, most eliminations' },
  { key: 'hell_in_a_cell', label: 'Hell in a Cell', detect: /\bhell in a cell\b/i, finish: 'pin_sub', noWinner: false, extras: [], surprise: false, hint: 'Winner, pinfall or submission' },
  { key: 'tlc', label: 'TLC / Tables, Ladders & Chairs', detect: /\btlc\b|\btables,? ladders,? (?:and|&) chairs\b/i, finish: null, noWinner: false, extras: [], surprise: false, hint: 'Winner' },
  { key: 'ladder', label: 'Ladder', detect: /\bladder match\b/i, finish: null, noWinner: false, extras: [], surprise: false, hint: 'Winner' },
  { key: 'cage', label: 'Steel cage', detect: /\bsteel cage\b|\bcage match\b/i, finish: 'cage', noWinner: true, extras: [], surprise: false, hint: 'Winner, pinfall / submission / escape' },
  { key: 'i_quit', label: 'I Quit', detect: /\bi quit\b/i, finish: null, noWinner: false, extras: [], surprise: false, hint: 'Winner' },
  { key: 'last_man_standing', label: 'Last Man Standing', detect: /\blast (?:man|woman) standing\b/i, finish: null, noWinner: false, extras: [], surprise: false, hint: 'Winner' },
  { key: 'submission_match', label: 'Submission match', detect: /\bsubmission match\b/i, finish: null, noWinner: false, extras: [], surprise: false, hint: 'Winner' },
  { key: 'elimination', label: 'Elimination match', detect: /\belimination match\b/i, finish: null, noWinner: false, extras: ['first_eliminated'], surprise: false, hint: 'Winner, first eliminated' },
  { key: 'no_dq', label: 'No DQ / Street Fight', detect: /\bstreet fight\b|\bno holds barred\b|\bno disqualification\b|\bno dq\b|\bhardcore\b|\bextreme rules\b|\btables match\b|\bfalls count anywhere\b|\bunsanctioned\b|\bdemon rules\b|\bbloodline rules\b|\btribal combat\b|\bweaponi[sz]ed\b|\btexas death\b|\blights out\b|\bno rules\b|\banything goes\b|\b(?:backlot|parking lot|bunkhouse) brawl\b/i, finish: 'no_dq', noWinner: true, extras: [], surprise: false, hint: 'Winner, pinfall / submission / other' },
  { key: 'standard', label: 'Standard', detect: /$^/, finish: 'standard', noWinner: true, extras: [], surprise: false, hint: 'Winner, how it ends' },
];

export const matchType = (k: string): MatchType => MATCH_TYPES.find((t) => t.key === k) ?? MATCH_TYPES[MATCH_TYPES.length - 1];

/** The most specific type named in an announcement (or "standard"). */
export function detectType(text: string): Stipulation {
  for (const t of MATCH_TYPES) if (t.detect.test(text)) return t.key;
  return 'standard';
}

/** Types where everyone is in it for themselves and the list of names is the field (MITB, Chamber, battle royal…). */
export const isFieldMatch = (k: string) => ['rumble', 'mitb_ladder', 'elimination_chamber', 'battle_royal', 'gauntlet'].includes(k);
/** Team-vs-team elimination: person questions need each team's members. */
export const isTeamElimination = (k: string) => ['survivor_series', 'wargames'].includes(k);
