import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { q, rpc } from './api';
import type { Group, MatchRow, PickRow, Profile, QuestionRow, ScoreRow, Season, Show, StorylineRow } from './types';
import { useAuth } from '@/providers/AuthProvider';
import { headToHead } from './engagement';

export function useShows() {
  return useQuery({
    queryKey: ['shows'],
    // admins can read drafts and cancelled shows too — the player screens never show them
    queryFn: async () => (await q<Show[]>(supabase.from('shows').select('*').order('starts_at', { ascending: true }))).filter((s) => !s.cancelled),
    refetchInterval: 60_000,
  });
}

export function useShow(id: string | undefined) {
  return useQuery({
    queryKey: ['show', id],
    enabled: !!id,
    queryFn: () => q<Show>(supabase.from('shows').select('*').eq('id', id!).single()),
    refetchInterval: 30_000,
  });
}

export function useQuestions(showId: string | undefined) {
  return useQuery({
    queryKey: ['questions', showId],
    enabled: !!showId,
    queryFn: async () => {
      const rows = await q<QuestionRow[]>(supabase.from('questions').select('*, options(*)').eq('show_id', showId!).order('sort'));
      return rows.map((r) => ({ ...r, options: [...r.options].sort((a, b) => a.sort - b.sort) }));
    },
  });
}

export function useMatches(showId: string | undefined) {
  return useQuery({
    queryKey: ['matches', showId],
    enabled: !!showId,
    queryFn: () => q<MatchRow[]>(supabase.from('matches').select('*').eq('show_id', showId!).order('sort')),
  });
}

export function useMyPicks(showId: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['picks', showId, userId],
    enabled: !!showId && !!userId,
    queryFn: () => q<PickRow[]>(supabase.from('picks').select('*').eq('show_id', showId!).eq('user_id', userId!)),
  });
}

/** Everyone's picks on a show — the database only returns them once the show has locked. */
export function useAllPicks(showId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['allPicks', showId],
    enabled: !!showId && enabled,
    queryFn: () => q<PickRow[]>(supabase.from('picks').select('*').eq('show_id', showId!)),
  });
}

/** Picks show instantly (with a tick) and stay that way; the server's answer replaces them a moment later. */
export function useSubmitPick(showId: string) {
  const qc = useQueryClient();
  const { userId } = useAuth();
  return useMutation({
    mutationFn: (v: { questionId: string; optionId: string; isLock: boolean }) => rpc('submit_pick', { p_question: v.questionId, p_option: v.optionId, p_lock: v.isLock }),
    onMutate: async (v) => {
      const key = ['picks', showId, userId];
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<PickRow[]>(key);
      qc.setQueryData<PickRow[]>(key, (old = []) => {
        const others = old.filter((p) => p.question_id !== v.questionId).map((p) => (v.isLock ? { ...p, is_lock: false } : p));
        const prev = old.find((p) => p.question_id === v.questionId);
        return [...others, { ...(prev ?? ({ user_id: userId, show_id: showId, question_id: v.questionId } as PickRow)), option_id: v.optionId, is_lock: v.isLock }];
      });
      return { before, key };
    },
    onError: (_e, _v, ctx) => { if (ctx) qc.setQueryData(ctx.key, ctx.before); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['picks', showId] }),
  });
}

export function useClearPick(showId: string) {
  const qc = useQueryClient();
  const { userId } = useAuth();
  return useMutation({
    mutationFn: (questionId: string) => rpc('clear_pick', { p_question: questionId }),
    onMutate: async (questionId) => {
      const key = ['picks', showId, userId];
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<PickRow[]>(key);
      qc.setQueryData<PickRow[]>(key, (old = []) => old.filter((p) => p.question_id !== questionId));
      return { before, key };
    },
    onError: (_e, _v, ctx) => { if (ctx) qc.setQueryData(ctx.key, ctx.before); },
    onSettled: () => qc.invalidateQueries({ queryKey: ['picks', showId] }),
  });
}

/** Typed name for a surprise-entrant pick (shown to your group after the lock). */
export function useCallSurprise(showId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { questionId: string; name: string }) => rpc('call_surprise', { p_question: v.questionId, p_name: v.name }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['picks', showId] }),
  });
}

/** Whether you've confirmed your picks for a card. */
export function useMyConfirmation(showId: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['confirmed', showId, userId],
    enabled: !!showId && !!userId,
    queryFn: async () => (await q<{ confirmed_at: string }[]>(supabase.from('pick_confirmations').select('confirmed_at').eq('show_id', showId!).eq('user_id', userId!))).length > 0,
  });
}

export function useConfirmPicks(showId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => rpc('confirm_picks', { p_show: showId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['confirmed', showId] });
      qc.invalidateQueries({ queryKey: ['progress'] });
    },
  });
}

export function useReveals() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['reveals', userId],
    enabled: !!userId,
    queryFn: async () => new Set((await q<{ show_id: string }[]>(supabase.from('reveals').select('show_id').eq('user_id', userId!))).map((r) => r.show_id)),
  });
}

export function useReveal() {
  const qc = useQueryClient();
  const { userId } = useAuth();
  return useMutation({
    mutationFn: (showId: string) => q(supabase.from('reveals').upsert({ user_id: userId!, show_id: showId })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['reveals'] }),
  });
}

export interface MyGroup extends Group {
  members: number;
  isHost: boolean;
}

export function useMyGroups() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['groups', userId],
    enabled: !!userId,
    queryFn: async () => {
      const ms = await q<{ group_id: string; role: string; groups: Group }[]>(supabase.from('memberships').select('group_id, role, groups(*)').eq('user_id', userId!).is('left_at', null));
      const ids = ms.map((m) => m.group_id);
      const counts = ids.length ? await q<{ group_id: string }[]>(supabase.from('memberships').select('group_id').in('group_id', ids).is('left_at', null)) : [];
      return ms.map((m) => ({ ...m.groups, isHost: m.role === 'owner', members: counts.filter((c) => c.group_id === m.group_id).length })) as MyGroup[];
    },
  });
}

export function useGroup(id: string | undefined) {
  return useQuery({
    queryKey: ['group', id],
    enabled: !!id && id !== 'global',
    queryFn: async () => {
      const group = await q<Group>(supabase.from('groups').select('*').eq('id', id!).single());
      const members = await q<{ user_id: string; role: string; joined_at: string; profiles: Pick<Profile, 'id' | 'display_name'> }[]>(
        supabase.from('memberships').select('user_id, role, joined_at, profiles(id, display_name)').eq('group_id', id!).is('left_at', null),
      );
      return { group, members };
    },
  });
}

/** Weekly head-to-heads you've won, across all your groups (for the Head-to-Head badge). */
export function useHeadToHeadWins(shows: Pick<Show, 'id' | 'starts_at'>[] | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['h2h-wins', userId, shows?.length],
    enabled: !!userId && !!shows,
    queryFn: async () => {
      const mine = await q<{ group_id: string }[]>(supabase.from('memberships').select('group_id').eq('user_id', userId!).is('left_at', null));
      const ids = mine.map((m) => m.group_id);
      if (!ids.length) return 0;
      const [members, rows] = await Promise.all([
        q<{ group_id: string; user_id: string }[]>(supabase.from('memberships').select('group_id, user_id').in('group_id', ids).is('left_at', null)),
        q<ScoreRow[]>(supabase.from('scores').select('*').in('group_id', ids)),
      ]);
      const now = new Date();
      return ids.reduce((n, g) => n + headToHead(userId!, members.filter((m) => m.group_id === g).map((m) => m.user_id), rows.filter((r) => r.group_id === g), shows!, now).record.wins, 0);
    },
  });
}

/** Score rows for a league (a group id, or "global"). */
export function useLeagueScores(league: string | undefined) {
  return useQuery({
    queryKey: ['scores', league],
    enabled: !!league,
    queryFn: () => {
      const base = supabase.from('scores').select('*');
      return q<ScoreRow[]>(league === 'global' ? base.is('group_id', null) : base.eq('group_id', league!));
    },
  });
}

export function useProfiles(ids: string[]) {
  const key = [...ids].sort().join(',');
  return useQuery({
    queryKey: ['profiles', key],
    enabled: ids.length > 0,
    queryFn: async () => new Map((await q<Profile[]>(supabase.from('profiles').select('id, display_name').in('id', ids))).map((p) => [p.id, p])),
  });
}

export function useSeasons() {
  return useQuery({ queryKey: ['seasons'], queryFn: () => q<Season[]>(supabase.from('seasons').select('*').order('starts_at')) });
}

export function useStoryline() {
  return useQuery({ queryKey: ['storyline'], queryFn: () => q<StorylineRow[]>(supabase.from('storyline').select('*').order('kind').order('title')) });
}

/** Your progress on several cards at once: picks made / questions, and whether your Lock is placed. */
export function useMyProgress(showIds: string[]) {
  const { userId } = useAuth();
  const key = [...showIds].sort().join(',');
  return useQuery({
    queryKey: ['progress-mine', userId, key],
    enabled: !!userId && showIds.length > 0,
    queryFn: async () => {
      const [picks, qs] = await Promise.all([
        q<{ show_id: string; is_lock: boolean }[]>(supabase.from('picks').select('show_id, is_lock').eq('user_id', userId!).in('show_id', showIds)),
        q<{ show_id: string }[]>(supabase.from('questions').select('show_id').in('show_id', showIds).eq('status', 'open')),
      ]);
      const out = new Map<string, { picked: number; total: number; lock: boolean }>();
      for (const id of showIds) out.set(id, { picked: 0, total: 0, lock: false });
      for (const x of qs) out.get(x.show_id)!.total++;
      for (const p of picks) {
        const o = out.get(p.show_id)!;
        o.picked++;
        if (p.is_lock) o.lock = true;
      }
      return out;
    },
  });
}
