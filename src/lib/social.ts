/**
 * Player cards and friends: anyone's card, worked out the same way yours is (confirmed scores only,
 * with YOUR Spoiler Shield respected so someone's level never gives a result away), plus friend
 * requests and search.
 */
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { q, rpc } from './api';
import type { Profile, ScoreRow } from './types';
import { useLeagueScores, useReveals, useShows } from './data';
import { hiddenShows } from './leaderboard';
import { badgesFor, levelFor, statsFor, type DeepCutStats } from './progress';
import { weeklyStreak } from './engagement';
import { eventTier } from './events';
import { occasionsFor } from './occasions';
import { useAuth } from '@/providers/AuthProvider';
import { tierFor, type Tier } from '@/components/TierFrame';

export const CARD_COLUMNS = 'id, display_name, username, showcase, card_color, card_emblem, catchphrase, fav_wrestler, card_art, card_pattern, card_effect, card_title';
export type PlayerProfile = Pick<Profile, 'id' | 'display_name' | 'username' | 'showcase' | 'card_color' | 'card_emblem' | 'catchphrase' | 'fav_wrestler' | 'card_art' | 'card_pattern' | 'card_effect' | 'card_title'>;

export function usePlayer(id: string | undefined) {
  return useQuery({
    queryKey: ['player', id],
    enabled: !!id,
    queryFn: () => q<PlayerProfile>(supabase.from('profiles').select(CARD_COLUMNS).eq('id', id!).single()),
  });
}

/** Cards for several people at once (friends lists). */
export function usePlayers(ids: string[]) {
  const key = [...ids].sort().join(',');
  return useQuery({
    queryKey: ['players', key],
    enabled: ids.length > 0,
    queryFn: async () => new Map((await q<PlayerProfile[]>(supabase.from('profiles').select(CARD_COLUMNS).in('id', ids))).map((p) => [p.id, p])),
  });
}

/** Global score rows with the viewer's unrevealed shows taken out. */
export function useVisibleGlobalScores() {
  const { profile } = useAuth();
  const all = useLeagueScores('global');
  const shows = useShows();
  const reveals = useReveals();
  const rows = useMemo(() => {
    const hidden = hiddenShows(shows.data ?? [], reveals.data ?? new Set(), profile?.spoiler_free !== false);
    return (all.data ?? []).filter((r) => !hidden.has(r.show_id));
  }, [all.data, shows.data, reveals.data, profile?.spoiler_free]);
  return { rows, shows: shows.data ?? [], isLoading: all.isLoading || shows.isLoading, ready: all.isSuccess && shows.isSuccess && reveals.isSuccess };
}

export function useDeepCutPlayerStats(id: string | undefined) {
  return useQuery({
    queryKey: ['deepcut', 'player-stats', id],
    enabled: !!id,
    staleTime: 10 * 60_000,
    queryFn: () => rpc<DeepCutStats>('deepcut_player_stats', { p_user: id }),
  });
}

/** Anyone's level, stats, streak and badges. Head-to-head wins stay private (they come from group tables). */
export function useCareer(id: string | undefined, headToHeadWins = 0) {
  const { rows, shows, ready } = useVisibleGlobalScores();
  const dc = useDeepCutPlayerStats(id);
  const allReady = ready && (dc.isSuccess || dc.isError);
  return useMemo(() => {
    const uid = id ?? '';
    const stats = statsFor(uid, rows);
    const streak = weeklyStreak(uid, rows, shows, new Date());
    const badges = badgesFor(uid, rows, {
      showStart: new Map(shows.map((s) => [s.id, s.starts_at])),
      weekStreakBest: streak.best,
      deepcut: dc.data ?? null,
      headToHeadWins,
    });
    // best finish at a Premium Live Event, for the PLE-only card rewards
    const ple = new Set(shows.filter((s) => s.kind === 'ple').map((s) => s.id));
    const tier = eventTier(uid, rows.filter((r) => r.group_id === null && ple.has(r.show_id)).map((r) => ({ event: r.show_id, user_id: r.user_id, points: r.points })));
    // limited items from real occasions (WrestleMania), checked alongside badges
    const occasions = occasionsFor(uid, rows, shows);
    return { stats, level: levelFor(stats.xp), streak, badges, occasions, earned: [...badges, ...occasions], rows, eventTier: tier, ready: allReady };
  }, [id, rows, shows, dc.data, headToHeadWins, allReady]);
}

/** You vs them: the cards you both played, won by points. */
export function versus(me: string, them: string, rows: ScoreRow[]): { shows: number; mine: number; theirs: number; tied: number } {
  const pts = (u: string) => new Map(rows.filter((r) => r.user_id === u && r.group_id === null).map((r) => [r.show_id, r.points]));
  const a = pts(me);
  const b = pts(them);
  const out = { shows: 0, mine: 0, theirs: 0, tied: 0 };
  for (const [show, pa] of a) {
    const pb = b.get(show);
    if (pb === undefined) continue;
    out.shows++;
    if (pa > pb) out.mine++;
    else if (pb > pa) out.theirs++;
    else out.tied++;
  }
  return out;
}

// ── Friends ─────────────────────────────────────────────────────────────────────────────────
export interface Friendships { friends: string[]; incoming: string[]; outgoing: string[] }
interface FriendRow { user_a: string; user_b: string; requested_by: string; status: 'pending' | 'accepted' }

/** Split friendship rows into friends / requests to you / requests you sent. */
export function splitFriendships(me: string, rows: FriendRow[]): Friendships {
  const out: Friendships = { friends: [], incoming: [], outgoing: [] };
  for (const r of rows) {
    const other = r.user_a === me ? r.user_b : r.user_a;
    if (r.status === 'accepted') out.friends.push(other);
    else if (r.requested_by === me) out.outgoing.push(other);
    else out.incoming.push(other);
  }
  return out;
}

export function useFriendships() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['friends', userId],
    enabled: !!userId,
    queryFn: async () => splitFriendships(userId!, await q<FriendRow[]>(supabase.from('friendships').select('user_a, user_b, requested_by, status'))),
  });
}

export type FriendAction = 'request' | 'accept' | 'decline' | 'remove';
export function useFriendAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ action, user }: { action: FriendAction; user: string }) =>
      action === 'request' ? rpc('friend_request', { p_user: user })
      : action === 'remove' ? rpc('friend_remove', { p_user: user })
      : rpc('friend_respond', { p_user: user, p_accept: action === 'accept' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['friends'] }),
  });
}

/** Find people by username or display name (2+ characters). */
export function useFindPlayers(term: string) {
  const { userId } = useAuth();
  const t = term.trim().replace(/[%_,()]/g, '');
  return useQuery({
    queryKey: ['find-players', t.toLowerCase()],
    enabled: t.length >= 2,
    staleTime: 30_000,
    queryFn: async () => (await q<PlayerProfile[]>(
      supabase.from('profiles').select(CARD_COLUMNS).or(`username.ilike.%${t}%,display_name.ilike.%${t}%`).limit(12),
    )).filter((p) => p.id !== userId),
  });
}

/** Each person's card tier (from their XP), for the rings round badges in tables and lists. */
export function useTiers(ids: string[]): Map<string, Tier> {
  const { rows } = useVisibleGlobalScores();
  const key = [...new Set(ids)].sort().join(',');
  return useMemo(() => new Map(key.split(',').filter(Boolean).map((u) => [u, tierFor(levelFor(statsFor(u, rows).xp).level)] as const)), [key, rows]);
}
