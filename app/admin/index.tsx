import React, { useState } from 'react';
import { Switch } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { q } from '@/lib/api';
import { Button, Card, Chip, ErrorText, H2, Input, Label, Loading, P, Row, Screen } from '@/components/ui';
import { parseLocal, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type Show, type ShowKind, type Season } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { c } from '@/theme/tokens';

export default function Admin() {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const shows = useQuery({ queryKey: ['admin-shows'], queryFn: () => q<Show[]>(supabase.from('shows').select('*').order('starts_at', { ascending: false })) });
  const [kind, setKind] = useState<ShowKind>('raw');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('');
  const [hours, setHours] = useState('3');
  const [taped, setTaped] = useState(false);
  const [taping, setTaping] = useState('');
  const [opens, setOpens] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (!profile?.is_admin) return <Screen><P>Admins only.</P></Screen>;
  if (shows.isLoading) return <Loading />;

  async function create() {
    setError(null);
    const starts = parseLocal(start);
    if (!starts) return setError(new Error('Start time must look like 2027-01-31 19:00'));
    const tapingAt = taped ? parseLocal(taping) : null;
    if (taped && !tapingAt) return setError(new Error('Taping time must look like 2027-01-24 19:00'));
    const opensAt = opens ? parseLocal(opens) : null;
    setBusy(true);
    try {
      const ends = new Date(Date.parse(starts) + Number(hours || 3) * 3600_000).toISOString();
      const row = await q<Show>(supabase.from('shows').insert({ kind, title: title.trim(), starts_at: starts, ends_at: ends, taping_starts_at: tapingAt, opens_at: opensAt }).select('*').single());
      await qc.invalidateQueries({ queryKey: ['admin-shows'] });
      router.push(`/admin/show/${row.id}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Row>
        <Button small variant="secondary" title="Storyline (champions, briefcases)" onPress={() => router.push('/admin/storyline')} />
      </Row>
      <Seasons />
      <Card>
        <H2>New show</H2>
        <Row style={{ flexWrap: 'wrap' }}>
          {(['raw', 'smackdown', 'ple', 'futures'] as ShowKind[]).map((k) => <Chip key={k} label={SHOW_KIND_LABEL[k]} active={kind === k} onPress={() => setKind(k)} />)}
        </Row>
        <Input label="Title" value={title} onChangeText={setTitle} placeholder={kind === 'futures' ? 'Road to the Royal Rumble — Futures' : kind === 'ple' ? 'Royal Rumble 2027' : 'Raw — 5 Jan'} />
        <Input label={kind === 'futures' ? 'Locks at (the event start), your local time' : 'Bell time, your local time'} value={start} onChangeText={setStart} placeholder="2027-01-31 19:00" />
        <Input label="Length (hours)" value={hours} onChangeText={setHours} keyboardType="numeric" />
        {kind === 'futures' ? <Input label="Picks open at (early-call bonus counts from here)" value={opens} onChangeText={setOpens} placeholder="2027-01-01 12:00" /> : null}
        <Row style={{ justifyContent: 'space-between' }}>
          <P>Pre-taped?</P>
          <Switch value={taped} onValueChange={setTaped} trackColor={{ true: c.primary, false: c.surfaceAlt }} />
        </Row>
        {taped ? <Input label="Taping starts (picks lock then)" value={taping} onChangeText={setTaping} placeholder="2027-01-24 19:00" /> : null}
        <Button title="Create (as draft)" onPress={create} loading={busy} disabled={!title.trim() || !start} />
        <ErrorText error={error} />
      </Card>
      <H2>Shows</H2>
      {(shows.data ?? []).map((s) => (
        <Card key={s.id} onPress={() => router.push(`/admin/show/${s.id}`)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>{SHOW_KIND_LABEL[s.kind]}</Label>
            <Label color={s.status === 'draft' ? c.gold : s.status === 'settled' ? c.good : c.primary}>{s.status}</Label>
          </Row>
          <H2>{s.title}</H2>
          <P muted>{when(s.starts_at)}</P>
        </Card>
      ))}
    </Screen>
  );
}

function Seasons() {
  const qc = useQueryClient();
  const seasons = useQuery({ queryKey: ['seasons'], queryFn: () => q<Season[]>(supabase.from('seasons').select('*').order('starts_at')) });
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<unknown>(null);
  async function add() {
    const a = parseLocal(from), b = parseLocal(to);
    if (!a || !b) return setError(new Error('Dates must look like 2027-01-01 00:00'));
    try {
      await q(supabase.from('seasons').insert({ name: name.trim(), starts_at: a, ends_at: b }));
      setName(''); setFrom(''); setTo('');
      qc.invalidateQueries({ queryKey: ['seasons'] });
    } catch (e) { setError(e); }
  }
  return (
    <Card>
      <H2>Seasons</H2>
      {(seasons.data ?? []).map((s) => <P key={s.id} muted>{s.name}: {when(s.starts_at)} → {when(s.ends_at)}</P>)}
      <Input value={name} onChangeText={setName} placeholder="Road to the big one" />
      <Row><Input value={from} onChangeText={setFrom} placeholder="From 2027-01-01 00:00" /></Row>
      <Row><Input value={to} onChangeText={setTo} placeholder="To 2027-04-20 00:00" /></Row>
      <Button small variant="secondary" title="Add season" onPress={add} disabled={!name.trim()} />
      <ErrorText error={error} />
    </Card>
  );
}
