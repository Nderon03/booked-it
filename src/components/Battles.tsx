/** The weekly battle on the home screen: data for BattleCard. Spoiler Shield applies to their points too. */
import React, { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { q, rpc } from '@/lib/api';
import { useProfiles } from '@/lib/data';
import { useFriendships, useVisibleGlobalScores } from '@/lib/social';
import { battleBoard, opponentIn, weekEnds, weekOf, type Battle } from '@/lib/battles';
import { countdown } from '@/lib/format';
import { useAuth } from '@/providers/AuthProvider';
import { BattleCard } from './BattleCard';
import { peek } from './CardPeek';

// shows go out on US evenings, so a show that ends past midnight UTC still counts for its own week
const SHOW_SHIFT_HOURS = 5;

export function Battles() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const friends = useFriendships();
  const { rows, shows } = useVisibleGlobalScores();
  const battles = useQuery({
    queryKey: ['battles', userId],
    enabled: !!userId,
    queryFn: () => q<Battle[]>(supabase.from('battles').select('week, user_a, user_b, started_by').order('week')),
  });
  const thisWeek = weekOf(new Date().toISOString());
  const people = useMemo(() => [...new Set([...(battles.data ?? []).map((b) => opponentIn(b, userId!)), ...(friends.data?.friends ?? [])])], [battles.data, friends.data, userId]);
  const profiles = useProfiles(people);
  const nameOf = (id: string) => profiles.data?.get(id)?.display_name ?? '…';
  const board = useMemo(() => {
    const weekOfShow = new Map(shows.map((s) => [s.id, weekOf(s.starts_at, SHOW_SHIFT_HOURS)]));
    const points = (u: string, w: string) => rows.filter((r) => r.user_id === u && weekOfShow.get(r.show_id) === w).reduce((n, r) => n + r.points, 0);
    return battleBoard(battles.data ?? [], userId ?? '', points, thisWeek);
  }, [battles.data, rows, shows, userId, thisWeek]);
  const [error, setError] = useState<string | null>(null);
  const start = useMutation({
    mutationFn: (friend: string) => rpc('start_battle', { p_friend: friend }),
    onMutate: () => setError(null),
    onError: (e) => setError((e as Error).message),
    onSettled: () => qc.invalidateQueries({ queryKey: ['battles'] }),
  });

  if (!userId || battles.isLoading || battles.isError) return null;
  const cur = board.current;
  return (
    <BattleCard
      scope="this week's shows"
      current={cur ? { opponent: nameOf(cur.opponent), me: cur.me, them: cur.them, endsIn: countdown(weekEnds(cur.week).toISOString()), record: board.records.get(cur.opponent) } : null}
      opponentId={cur?.opponent}
      onOpen={(id) => peek(id)}
      last={board.last && board.last.week === weekOf(new Date(Date.now() - 7 * 86_400_000).toISOString()) ? { ...board.last, opponent: nameOf(board.last.opponent) } : null}
      friends={(friends.data?.friends ?? []).map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name))}
      onStart={(id) => start.mutate(id)}
      starting={start.isPending ? start.variables ?? null : null}
      error={error}
      onAddFriends={() => router.push('/friends')}
    />
  );
}
