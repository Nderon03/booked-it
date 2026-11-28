import React, { useEffect, useState } from 'react';
import { Switch } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Button, Card, Disclaimer, ErrorText, H2, Input, P, Row, Screen } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { c } from '@/theme/tokens';

export default function Me() {
  const { profile, refreshProfile, signOut, userId } = useAuth();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setName(profile?.display_name ?? ''), [profile?.display_name]);

  async function save(patch: { display_name?: string; spoiler_free?: boolean }) {
    setSaving(true); setError(null);
    const { error } = await supabase.from('profiles').update(patch).eq('id', userId!);
    setSaving(false);
    if (error) setError(error); else refreshProfile();
  }

  return (
    <Screen>
      <Card>
        <H2>Your name</H2>
        <Input value={name} onChangeText={setName} maxLength={30} placeholder="What your group calls you" />
        <Button title="Save" onPress={() => save({ display_name: name.trim() })} loading={saving} disabled={!name.trim() || name.trim() === profile?.display_name} />
      </Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2>Spoiler Shield</H2>
          <Switch value={profile?.spoiler_free !== false} onValueChange={(v) => save({ spoiler_free: v })} trackColor={{ true: c.primary, false: c.surfaceAlt }} />
        </Row>
        <P muted>Results, scores and tables stay hidden until you tap reveal on each show. Notifications never include results either way.</P>
      </Card>
      {profile?.is_admin ? <Button title="Admin: cards & results" variant="secondary" onPress={() => router.push('/admin')} /> : null}
      <Button title="Sign out" variant="ghost" onPress={signOut} />
      <ErrorText error={error} />
      <Disclaimer />
    </Screen>
  );
}
