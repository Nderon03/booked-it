import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/api';
import { Button, Card, Disclaimer, ErrorText, H1, Loading, P, Screen } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import type { Group } from '@/lib/types';
import { savePendingInvite } from '@/lib/pendingInvite';

/** Invite links land here. Signed-out visitors see the group, then sign in and come back. */
export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session } = useAuth();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const preview = useQuery({
    queryKey: ['preview', code],
    enabled: !!session && !!code,
    queryFn: async () => (await rpc<{ name: string; members: number }[]>('group_preview', { p_code: code }))[0] ?? null,
  });

  if (!session) {
    return (
      <Screen>
        <H1>You’re invited</H1>
        <P muted>Sign in to join the group with code {String(code).toUpperCase()}.</P>
        <Button title="Sign in to join" onPress={() => { savePendingInvite(String(code)); router.push('/sign-in'); }} />
        <Disclaimer />
      </Screen>
    );
  }
  if (preview.isLoading) return <Loading />;

  async function join() {
    setBusy(true); setError(null);
    try {
      const g = await rpc<Group>('join_group', { p_code: code });
      await qc.invalidateQueries({ queryKey: ['groups'] });
      router.replace(`/group/${g.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      {preview.data ? (
        <Card tone="primary">
          <H1>{preview.data.name}</H1>
          <P muted>{preview.data.members} member{preview.data.members === 1 ? '' : 's'} calling every Raw, SmackDown and PLE.</P>
          <Button title="Join group" onPress={join} loading={busy} />
        </Card>
      ) : (
        <P>That invite code doesn’t exist. Check it with whoever sent it.</P>
      )}
      <ErrorText error={error} />
    </Screen>
  );
}
