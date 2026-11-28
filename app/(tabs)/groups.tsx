import React, { useState } from 'react';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useMyGroups } from '@/lib/data';
import { rpc } from '@/lib/api';
import { Button, Card, Empty, ErrorText, H2, Input, Loading, P, Row, Screen } from '@/components/ui';
import type { Group } from '@/lib/types';
import { c } from '@/theme/tokens';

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
  return (
    <Screen>
      <Card onPress={() => router.push('/group/global')}>
        <H2>Everyone</H2>
        <P muted>The global league — every player, every show.</P>
      </Card>
      {(groups.data ?? []).length === 0 ? <Empty title="No groups yet" body="Make one for your group chat and send the link, or join with a code." /> : null}
      {(groups.data ?? []).map((g) => (
        <Card key={g.id} onPress={() => router.push(`/group/${g.id}`)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>{g.name}</H2>
            <P muted>{g.members} {g.members === 1 ? 'member' : 'members'}</P>
          </Row>
        </Card>
      ))}
      <Card>
        <H2>New group</H2>
        <Input value={name} onChangeText={setName} placeholder="e.g. The Locker Room" maxLength={40} />
        <Button title="Create group" onPress={() => run('create')} loading={busy === 'create'} disabled={!name.trim()} />
      </Card>
      <Card>
        <H2>Join with a code</H2>
        <Input value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="ABC123" autoCapitalize="characters" maxLength={6} />
        <Button title="Join" variant="secondary" onPress={() => run('join')} loading={busy === 'join'} disabled={code.trim().length < 6} />
      </Card>
      <ErrorText error={error} />
      <P muted style={{ fontSize: 12, color: c.faint }}>Your picks count in every group you’re in — you pick once per card.</P>
    </Screen>
  );
}
