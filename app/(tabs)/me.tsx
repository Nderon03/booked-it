import React, { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { Avatar, Button, Card, Disclaimer, ErrorText, Input, Label, P, Row, Screen, Strong } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { c, space } from '@/theme/tokens';

export default function Me() {
  const { profile, refreshProfile, signOut, userId, session } = useAuth();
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
      <Row gap={4}>
        <Avatar name={profile?.display_name ?? '?'} size={64} />
        <View style={{ flex: 1 }}>
          <Strong style={{ fontSize: 20 }}>{profile?.display_name}</Strong>
          <P muted style={{ fontSize: 13 }}>{session?.user.email}</P>
        </View>
      </Row>

      <Card>
        <Input label="Display name" value={name} onChangeText={setName} maxLength={30} placeholder="What your group calls you" />
        <Button title="Save name" small variant="secondary" onPress={() => save({ display_name: name.trim() })} loading={saving} disabled={!name.trim() || name.trim() === profile?.display_name} />
      </Card>

      <Card>
        <Row gap={3} style={{ alignItems: 'flex-start' }}>
          <Ionicons name="eye-off-outline" size={22} color={c.primary} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, gap: space(1) }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Strong>Spoiler Shield</Strong>
              <Switch value={profile?.spoiler_free !== false} onValueChange={(v) => save({ spoiler_free: v })} trackColor={{ true: c.primary, false: c.raised }} thumbColor="#fff" />
            </Row>
            <P muted style={{ fontSize: 14 }}>Results, scores and tables stay hidden until you tap reveal on each show. Notifications never include results either way.</P>
          </View>
        </Row>
      </Card>

      {profile?.is_admin ? (
        <Card onPress={() => router.push('/admin')} style={{ paddingVertical: space(3.5) }}>
          <Row gap={3}>
            <Ionicons name="construct-outline" size={20} color={c.gold} />
            <View style={{ flex: 1 }}>
              <Label color={c.gold}>Admin</Label>
              <Strong>Cards, storyline & results</Strong>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.faint} />
          </Row>
        </Card>
      ) : null}

      <Button title="Sign out" variant="ghost" icon="log-out-outline" onPress={signOut} />
      <ErrorText error={error} />
      <Disclaimer />
    </Screen>
  );
}
