/**
 * BLITZ: head to head with a friend, 60 seconds, typed answers, a point for each right one.
 * Everything is checked and timed on the server (blitz_* functions); this is only the plumbing.
 * The same file is in all three apps: keep them in step (only BLITZ_APP differs).
 */
import { Platform, Share } from 'react-native';
import * as Linking from 'expo-linking';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/api';
import { env } from '@/lib/env';
import { BLITZ_APP } from './app';

export interface BlitzGuess { name: string; correct: boolean; prompt?: string | null; answer?: string | null }
export interface BlitzPlayer { user_id: string; name: string; me: boolean; state: 'waiting' | 'playing' | 'done'; score: number | null; guesses: BlitzGuess[] | null }
export interface BlitzView {
  id: string; code: string; created_at: string; players: BlitzPlayer[]; seconds: number; pool: number | null;
  can_join: boolean; prompt: string | null; started_at: string | null; server_now: string; finished: boolean;
  /** name_many: one question, name as many as you can. quickfire: a run of questions, one answer each. */
  mode: 'name_many' | 'quickfire';
  /** quickfire: which question you're on (1-based) */
  q_number?: number | null;
  missed: string[] | null;
  /** quickfire, once your turn is over: each question either of you reached, with the answer */
  review?: BlitzReview[] | null;
}
export interface BlitzTick { raw: string; correct: boolean }
export interface BlitzReview { n: number; prompt: string; answer: string; me: BlitzTick | null; them: BlitzTick | null }
export interface GuessResult { correct: boolean; name?: string; score?: number; repeat?: boolean; empty?: boolean; answer?: string | null; next?: string | null; q_number?: number | null }
export interface BlitzListItem { code: string; created_at: string; my_state: BlitzPlayer['state']; my_score: number | null; them: { name: string; state: BlitzPlayer['state']; score: number | null } | null }

export const useBlitzMine = () => useQuery({ queryKey: ['blitz-mine'], queryFn: () => rpc<BlitzListItem[]>('blitz_mine'), refetchInterval: 30_000 });

/** Polls while the other player hasn't finished, so playing at the same time just works. */
export const useBlitz = (code: string | undefined) => useQuery({
  queryKey: ['blitz', code], enabled: !!code,
  queryFn: () => rpc<BlitzView>('blitz_view', { p_code: code }),
  refetchInterval: (q) => {
    const v = q.state.data as BlitzView | undefined;
    if (!v) return false;
    const waiting = v.players.length < 2 || v.players.some((p) => p.state !== 'done');
    return waiting ? 4_000 : false;
  },
});

export function useBlitzCreate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rematchOf?: string) => rpc<{ id: string; code: string }>('blitz_create', rematchOf ? { p_rematch: rematchOf } : {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['blitz-mine'] }),
  });
}

export function useBlitzStart(code: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => rpc<BlitzView>('blitz_start', { p_code: code }), onSuccess: (v) => qc.setQueryData(['blitz', code], v) });
}
export const blitzGuess = (code: string, answer: string) => rpc<GuessResult>('blitz_guess', { p_code: code, p_answer: answer });
export function useBlitzFinish(code: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => rpc<BlitzView>('blitz_finish', { p_code: code }),
    onSuccess: (v) => { qc.setQueryData(['blitz', code], v); qc.invalidateQueries({ queryKey: ['blitz-mine'] }); },
  });
}

export function blitzUrl(code: string): string {
  if (env.appUrl) return `${env.appUrl}/blitz/${code}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/blitz/${code}`;
  return Linking.createURL(`/blitz/${code}`);
}

/** The challenge message: your score if you've played (the question stays a surprise). */
export function challengeText(code: string, myScore: number | null): string {
  const url = blitzUrl(code);
  return myScore != null
    ? `I got ${myScore} in 60 seconds on ${BLITZ_APP.name} Blitz. ${BLITZ_APP.same[0].toUpperCase()}${BLITZ_APP.same.slice(1)}, your go. Beat me: ${url}`
    : `Blitz on ${BLITZ_APP.name}: 60 seconds, ${BLITZ_APP.same} for both of us. Your go: ${url}`;
}

export async function shareChallenge(code: string, myScore: number | null): Promise<'shared' | 'copied'> {
  const message = challengeText(code, myScore);
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: object) => Promise<void> }) : null;
    if (nav?.share) { await nav.share({ title: `${BLITZ_APP.name} Blitz`, text: message }).catch(() => {}); return 'shared'; }
    await nav?.clipboard?.writeText(message).catch(() => {});
    return 'copied';
  }
  await Share.share({ message });
  return 'shared';
}

/** Friendly words for the server's refusals. */
export function blitzError(e: unknown): string {
  const m = String((e as { message?: string; code?: string })?.message ?? '') + String((e as { code?: string })?.code ?? '');
  if (/blitz_full/.test(m)) return 'This Blitz already has two players. Start your own and send it to a friend.';
  if (/blitz_not_found/.test(m)) return 'That Blitz doesn’t exist. Check the link with whoever sent it.';
  if (/blitz_time_up/.test(m)) return 'Time’s up.';
  if (/no_question/.test(m)) return 'No Blitz questions are ready yet. Try again later.';
  return (e as { message?: string })?.message ?? 'Something went wrong';
}
