/**
 * Reactions: an emoji on a friend's or group mate's pick once it has locked. One each per pick,
 * changeable; tap yours again to take it back. Targets are app-specific strings (see the
 * reactions migration); the tally is pure, see __tests__/reactions.test.ts.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { q, rpc } from './api';
import { useAuth } from '@/providers/AuthProvider';

import { applyReaction, type Emoji, type Reaction } from './reactionTally';
export * from './reactionTally';

const key = (targets: string[]) => ['reactions', [...targets].sort().join(',')];

export function useReactions(targets: string[]) {
  return useQuery({
    queryKey: key(targets),
    enabled: targets.length > 0,
    refetchInterval: 60_000,
    queryFn: () => q<Reaction[]>(supabase.from('reactions').select('owner, target, author, emoji').in('target', targets)),
  });
}

export function useReact(targets: string[]) {
  const qc = useQueryClient();
  const { userId } = useAuth();
  return useMutation({
    mutationFn: ({ owner, target, emoji }: { owner: string; target: string; emoji: Emoji | null }) =>
      rpc('react', { p_owner: owner, p_target: target, p_emoji: emoji }),
    onMutate: async ({ owner, target, emoji }) => {
      await qc.cancelQueries({ queryKey: key(targets) });
      const before = qc.getQueryData<Reaction[]>(key(targets));
      qc.setQueryData<Reaction[]>(key(targets), (old) => applyReaction(old ?? [], { owner, target, author: userId ?? '', emoji }));
      return { before };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key(targets), ctx?.before),
    onSettled: () => qc.invalidateQueries({ queryKey: key(targets) }),
  });
}
