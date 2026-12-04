/**
 * Once the card has locked: your friends' and group mates' Locks, with reactions. The pick is
 * shown, not whether it came off, so Spoiler Shield is never broken here.
 */
import React from 'react';
import { View } from 'react-native';
import { useGroupMates, useProfiles } from '@/lib/data';
import { useFriendships } from '@/lib/social';
import type { PickRow, QuestionRow } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { PicksWithReactions, type PickRow as Row } from './Reactions';
import { Card, P, SectionHeader } from './ui';
import { space } from '@/theme/tokens';

export function MatesLocks({ showId, picks, questions }: { showId: string; picks: PickRow[]; questions: QuestionRow[] }) {
  const { userId } = useAuth();
  const friends = useFriendships();
  const mates = useGroupMates();
  const people = new Set([...(friends.data?.friends ?? []), ...(mates.data ?? []), ...(userId ? [userId] : [])]);
  const locks = picks.filter((p) => p.is_lock && people.has(p.user_id));
  const names = useProfiles(locks.map((p) => p.user_id));
  if (!locks.some((p) => p.user_id !== userId)) return null;
  const rows: Row[] = locks.map((p) => {
    const q = questions.find((x) => x.id === p.question_id);
    const o = q?.options.find((x) => x.id === p.option_id);
    return { owner: p.user_id, name: names.data?.get(p.user_id)?.display_name ?? '…', pick: p.called_name || o?.label || 'A pick', sub: q?.prompt, target: `lock:${showId}` };
  });
  return (
    <View style={{ gap: space(2.5) }}>
      <SectionHeader title="Your mates’ Locks" />
      <P muted style={{ fontSize: 13, marginTop: -space(1.5) }}>Everyone’s surest pick on this card. Give them some stick.</P>
      <Card style={{ paddingVertical: 0 }}>
        <PicksWithReactions rows={rows} />
      </Card>
    </View>
  );
}
