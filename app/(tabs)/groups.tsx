import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useMyGroups } from '@/lib/data';
import { rpc } from '@/lib/api';
import { Avatar, Button, Card, Empty, ErrorText, Input, LoadError, Loading, P, Row, Screen, SectionHeader, Strong } from '@/components/ui';
import type { Group } from '@/lib/types';
import { c, space } from '@/theme/tokens';

export default function Groups() {
  const groups = useMyGroups();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function run(kind: 'create' | 'join') {
    setBusy(kind); setError(null);
    try {
      const g = kind === 'create' ? await rpc<Group>('create_group', { p_name: name }) : await rpc<Group>('join_group', { p_code: code });
      setName(''); setCode('');
      await qc.invalidateQueries({ queryKey: ['groups'] });
      router.push(`/group/${g.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  if (groups.isLoading) return <Loading />;
  if (groups.isError) return <LoadError error={groups.error} onRetry={() => groups.refetch()} />;
  const list = groups.data ?? [];
  return (
    <Screen>
      <View style={{ gap: space(3) }}>
        <SectionHeader title="Your groups" />
        {list.length === 0 ? <Empty icon="people-outline" title="No groups yet" body="Make one for your group chat and send the link — or join with a code below." /> : null}
        {list.map((g) => (
          <Card key={g.id} onPress={() => router.push(`/group/${g.id}`)} style={{ paddingVertical: space(3.5) }}>
            <Row gap={3}>
              <Avatar name={g.name} size={42} />
              <View style={{ flex: 1 }}>
                <Strong style={{ fontSize: 16 }}>{g.name}</Strong>
                <P muted style={{ fontSize: 13 }}>{g.members} {g.members === 1 ? 'member' : 'members'}{g.isHost ? ' · ★ You host' : ''}</P>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.faint} />
            </Row>
          </Card>
        ))}
        <Card onPress={() => router.push('/group/global')} style={{ paddingVertical: space(3.5) }}>
          <Row gap={3}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="globe-outline" size={20} color={c.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <Strong style={{ fontSize: 16 }}>Everyone</Strong>
              <P muted style={{ fontSize: 13 }}>The global table — every player, every show</P>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.faint} />
          </Row>
        </Card>
      </View>

      <View style={{ gap: space(3) }}>
        <SectionHeader title="Start or join" />
        <Card>
          <Input label="New group" value={name} onChangeText={setName} placeholder="e.g. The Locker Room" maxLength={40} />
          <Button title="Create group" icon="add" onPress={() => run('create')} loading={busy === 'create'} disabled={!name.trim()} />
        </Card>
        <Card>
          <Input label="Have an invite code?" value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="ABC123" autoCapitalize="characters" maxLength={6} style={{ letterSpacing: 4, fontSize: 18 }} />
          <Button title="Join group" icon="enter-outline" variant="secondary" onPress={() => run('join')} loading={busy === 'join'} disabled={code.trim().length < 6} />
        </Card>
        <ErrorText error={error} />
        <P faint style={{ fontSize: 12.5, textAlign: 'center' }}>You pick once per card — your picks count in every group you’re in.</P>
      </View>
    </Screen>
  );
}
