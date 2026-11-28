import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { q } from '@/lib/api';
import { useStoryline } from '@/lib/data';
import { Button, Card, Chip, ErrorText, H2, Input, Label, P, Row, Screen } from '@/components/ui';
import { c } from '@/theme/tokens';

/** Champions and Money in the Bank holders. Active briefcase holders get a cash-in question on every card. */
export default function Storyline() {
  const rows = useStoryline();
  const qc = useQueryClient();
  const [kind, setKind] = useState<'champion' | 'mitb'>('mitb');
  const [title, setTitle] = useState('');
  const [holder, setHolder] = useState('');
  const [error, setError] = useState<unknown>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['storyline'] });

  async function add() {
    setError(null);
    try {
      await q(supabase.from('storyline').insert({ kind, title: title.trim(), holder: holder.trim(), since: new Date().toISOString().slice(0, 10) }));
      setTitle(''); setHolder('');
      refresh();
    } catch (e) { setError(e); }
  }
  async function toggle(id: string, active: boolean) {
    await q(supabase.from('storyline').update({ active, updated_at: new Date().toISOString() }).eq('id', id));
    refresh();
  }

  return (
    <Screen>
      <P muted>After changing a briefcase holder, open each upcoming card and tap “Sync questions”. Cards that already locked are never changed.</P>
      {(rows.data ?? []).map((r) => (
        <Card key={r.id} style={!r.active ? { opacity: 0.5 } : undefined}>
          <Label color={r.kind === 'mitb' ? c.lock : c.muted}>{r.kind === 'mitb' ? 'Money in the Bank' : 'Champion'} · {r.title}</Label>
          <H2>{r.holder}</H2>
          <Button small variant="secondary" title={r.active ? (r.kind === 'mitb' ? 'Cashed in / lost it' : 'No longer champion') : 'Make active again'} onPress={() => toggle(r.id, !r.active)} />
        </Card>
      ))}
      <Card>
        <H2>Add</H2>
        <Row>
          <Chip label="Briefcase holder" active={kind === 'mitb'} onPress={() => setKind('mitb')} />
          <Chip label="Champion" active={kind === 'champion'} onPress={() => setKind('champion')} />
        </Row>
        <Input label={kind === 'mitb' ? 'Briefcase' : 'Title'} value={title} onChangeText={setTitle} placeholder={kind === 'mitb' ? "men's briefcase" : 'World Heavyweight Championship'} />
        <Input label="Holder" value={holder} onChangeText={setHolder} placeholder="Ring name" />
        <Button title="Add" onPress={add} disabled={!title.trim() || !holder.trim()} />
        <ErrorText error={error} />
      </Card>
    </Screen>
  );
}
