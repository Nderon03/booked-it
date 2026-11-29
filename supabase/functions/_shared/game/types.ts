/**
 * Shared game types. This folder is plain TypeScript with no dependencies, so the exact same code
 * runs in the app, in the Jest tests and in the Supabase Edge Functions (Deno). Imports between
 * these files use explicit `.ts` extensions because Deno requires them.
 */

export type ShowKind = 'raw' | 'smackdown' | 'ple' | 'futures';

export type Stipulation =
  | 'standard'
  | 'no_dq'
  | 'ladder'
  | 'cage'
  | 'hell_in_a_cell'
  | 'tlc'
  | 'i_quit'
  | 'last_man_standing'
  | 'submission_match'
  | 'elimination' // generic elimination match
  | 'survivor_series' // Traditional Survivor Series elimination match (teams)
  | 'elimination_chamber'
  | 'wargames'
  | 'mitb_ladder' // Money in the Bank ladder match
  | 'battle_royal'
  | 'gauntlet'
  | 'rumble';

/** One side of a match: a single wrestler, or a team (label "A & B", names ["A", "B"]). */
export interface Side {
  label: string;
  names: string[];
}

export interface MatchDef {
  key: string;
  stipulation: Stipulation;
  sides: Side[];
  titleName?: string | null;
  /** true when the title can change hands (the champion is one of the sides) */
  isTitleMatch?: boolean;
  /** which side holds the title going in — lets "A def. B" settle "does the title change hands?" */
  championSide?: number | null;
  isKickoff?: boolean;
  /** "Men's Royal Rumble" etc. — used in prompts */
  name?: string | null;
}

export interface OptionDef {
  /** stable key inside the question (used to keep picks when a card is regenerated) */
  key: string;
  label: string;
  /** points for a correct pick before multipliers */
  points: number;
  /** points lost when this option is Locked and wrong (0 = nothing lost; only safe-bet answers cost) */
  lockPenalty: number;
  /** the catch-all "surprise / someone else" option */
  isCatchAll?: boolean;
}

export type QuestionKind =
  | 'winner'
  | 'finish'
  | 'fall'
  | 'title_change'
  | 'first_eliminated'
  | 'most_eliminations'
  | 'iron_man'
  | 'entrant_1'
  | 'entrant_30'
  | 'winner_entry_band'
  | 'surprise_count'
  | 'title_changes_count'
  | 'any_dq'
  | 'mitb_cash_in'
  | 'mitb_cash_in_success'
  | 'futures_winner'
  | 'sole_survivor';

export interface QuestionDef {
  key: string;
  matchKey?: string | null;
  kind: QuestionKind;
  prompt: string;
  options: OptionDef[];
  lockable: boolean;
  /** never settles from automatic sources; needs an admin tap with evidence */
  adminConfirmOnly: boolean;
  /** several options can be correct at once (e.g. a tie for most eliminations) */
  multiCorrect?: boolean;
  /** futures: earlier picks earn up to +50% */
  earlyBonus?: boolean;
  /** resolved from other questions' answers instead of from sources */
  derived?: 'title_changes_count' | 'any_dq' | 'mirror' | null;
}

export const LOCK_MIN_PENALTY = 0;
