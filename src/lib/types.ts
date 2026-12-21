import type { Side } from '@game/types.ts';

/** What the app may read from profiles (push details are private — see migration 20261220000001). */
export const PROFILE_COLUMNS = 'id, display_name, is_admin, spoiler_free, created_at, name_set, username, showcase, card_color, card_emblem, catchphrase, fav_wrestler, card_art, card_pattern, card_effect, card_title';
export interface Profile { id: string; display_name: string; username?: string; is_admin: boolean; spoiler_free: boolean; push_token?: string | null; name_set?: boolean;
  showcase?: string[]; card_color?: string | null; card_emblem?: string | null; catchphrase?: string | null; fav_wrestler?: string | null;
  card_art?: string | null; card_pattern?: string | null; card_effect?: string | null; card_title?: string | null }
export type ShowKind = 'raw' | 'smackdown' | 'ple' | 'futures';
export interface Show {
  id: string; kind: ShowKind; title: string; starts_at: string; ends_at: string; taping_starts_at: string | null;
  locked_early_at: string | null; locks_at: string; opens_at: string | null; status: 'draft' | 'published' | 'settled';
  settled_at: string | null; result_source_urls: string[]; source_page?: string | null; auto_managed?: boolean; cancelled?: boolean; time_confirmed?: boolean; auto_key?: string | null;
}
export interface MatchRow {
  id: string; show_id: string; key: string; sort: number; stipulation: string; name: string | null; sides: Side[];
  title_name: string | null; is_title_match: boolean; is_kickoff: boolean; champion_side: number | null; mirror_show_id: string | null; mirror_question_key: string | null;
  source_url?: string | null;
}
export interface OptionRow { id: string; question_id: string; key: string; label: string; points: number; lock_penalty: number; is_catch_all: boolean; sort: number }
export interface QuestionRow {
  id: string; show_id: string; key: string; match_key: string | null; kind: string; prompt: string; sort: number; lockable: boolean;
  admin_confirm_only: boolean; multi_correct: boolean; early_bonus: boolean; derived: string | null; mirror_of: string | null;
  status: 'open' | 'settled' | 'void'; correct_option_ids: string[]; void_reason: string | null; resolved_by: string | null; created_at?: string;
  options: OptionRow[];
}
export interface PickRow { user_id: string; question_id: string; option_id: string; show_id: string; is_lock: boolean; picked_at: string; called_name?: string | null }
export interface Group { id: string; name: string; invite_code: string; created_by: string; created_at: string }
export interface ScoreRow {
  show_id: string; group_id: string | null; user_id: string; points: number; correct: number; bold_correct: number; first_pick_at: string;
  breakdown: { questionId: string; optionId: string; correct: boolean; isLock: boolean; void: boolean; share: number; points: number }[];
}
export interface Season { id: string; name: string; starts_at: string; ends_at: string }
export interface StorylineRow { id: string; kind: 'champion' | 'mitb'; title: string; holder: string; since: string | null; active: boolean }

export const SHOW_KIND_LABEL: Record<ShowKind, string> = { raw: 'Raw', smackdown: 'SmackDown', ple: 'Premium Live Event', futures: 'Futures' };
