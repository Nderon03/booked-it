import React, { useState } from 'react';
import { Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { invoke, q } from '@/lib/api';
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
  const [page, setPage] = useState('');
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
      const row = await q<Show>(supabase.from('shows').insert({ kind, title: title.trim(), starts_at: starts, ends_at: ends, taping_starts_at: tapingAt, opens_at: opensAt, source_page: page.trim() ? page.trim().replace(/^https?:\/\/(www\.)?wwe\.com/, '') : null }).select('*').single());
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
      <Inbox />
      <Autopilot />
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
        {kind === 'ple' ? <Input label="WWE.com event page (matches are read from here)" value={page} onChangeText={setPage} placeholder="/shows/royalrumble/2027" autoCapitalize="none" /> : null}
        {kind === 'raw' || kind === 'smackdown' ? <P muted style={{ fontSize: 13 }}>Weekly Raw and SmackDown are created automatically — only add one here for a special date.</P> : null}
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

/** Everything that needs a person, in one place. */
function Inbox() {
  const pending = useQuery({
    queryKey: ['admin-inbox'],
    queryFn: async () => {
      const sugg = await q<{ show_id: string; shows: { title: string } }[]>(supabase.from('match_suggestions').select('show_id, shows(title)').eq('status', 'pending'));
      const ended = await q<{ id: string; title: string }[]>(supabase.from('shows').select('id, title').eq('status', 'published').eq('cancelled', false).lt('ends_at', new Date(Date.now() - 3 * 3600_000).toISOString()));
      const times = await q<{ id: string; title: string }[]>(supabase.from('shows').select('id, title').eq('time_confirmed', false).eq('cancelled', false).gt('starts_at', new Date().toISOString()));
      const byShow = new Map<string, { title: string; n: number }>();
      for (const x of sugg) byShow.set(x.show_id, { title: x.shows?.title ?? 'Show', n: (byShow.get(x.show_id)?.n ?? 0) + 1 });
      return { suggestions: [...byShow.entries()], awaiting: ended, times };
    },
    refetchInterval: 60_000,
  });
  const items = [
    ...(pending.data?.suggestions ?? []).map(([id, v]) => ({ id, text: `${v.title}: ${v.n} announcement${v.n > 1 ? 's' : ''} to check` })),
    ...(pending.data?.awaiting ?? []).map((s) => ({ id: s.id, text: `${s.title}: results waiting for you` })),

  ];
  return (
    <Card tone={items.length ? 'gold' : undefined}>
      <H2>Needs you</H2>
      {items.length === 0 ? <P muted>Nothing — autopilot has it covered.</P> : items.map((i) => (
        <Button key={i.id + i.text} small variant="secondary" title={i.text} onPress={() => router.push(`/admin/show/${i.id}`)} />
      ))}
    </Card>
  );
}

/** Run the autopilot now (it also runs every 15 minutes) and see what it did. */
function Autopilot() {
  const qc = useQueryClient();
  const [log, setLog] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const schedule = useQuery({ queryKey: ['schedule'], queryFn: () => q<{ id: string; kind: string; weekday: number; start_local: string; active: boolean }[]>(supabase.from('show_schedule').select('*').order('weekday')) });
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  async function go() {
    setBusy(true); setError(null);
    try {
      const r = await invoke<{ log: string[] }>('autopilot', { run: true });
      setLog(r.log.length ? r.log : ['Nothing to do right now.']);
      qc.invalidateQueries();
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function toggle(id: string, active: boolean) {
    await q(supabase.from('show_schedule').update({ active }).eq('id', id));
    schedule.refetch();
  }
  return (
    <Card>
      <H2>Autopilot</H2>
      <P muted style={{ fontSize: 14 }}>Every 15 minutes: creates weekly shows, reads WWE.com announcements onto cards, publishes them, locks early if spoilers appear, reminds players, then collects and publishes results.</P>
      {(schedule.data ?? []).map((r) => (
        <Row key={r.id} style={{ justifyContent: 'space-between' }}>
          <P>{r.kind === 'raw' ? 'Raw' : 'SmackDown'} · {days[r.weekday]} {r.start_local.slice(0, 5)} ET</P>
          <Switch value={r.active} onValueChange={(v) => toggle(r.id, v)} trackColor={{ true: c.primary, false: c.surfaceAlt }} />
        </Row>
      ))}
      <Health />
      <Button small title="Run now" icon="play" onPress={go} loading={busy} />
      {log ? log.map((l, i) => <P key={i} muted style={{ fontSize: 12.5 }}>• {l}</P>) : null}
      <ErrorText error={error} />
    </Card>
  );
}

/** When the autopilot last ran and what it did — a warning if it has stopped. */
function Health() {
  const runs = useQuery({ queryKey: ['runs'], refetchInterval: 60_000, queryFn: () => q<{ id: number; ran_at: string; ok: boolean; log: string[]; trigger?: string }[]>(supabase.from('autopilot_runs').select('*').order('ran_at', { ascending: false }).limit(12)) });
  const [open, setOpen] = useState(false);
  const last = runs.data?.[0];
  const auto = runs.data?.find((r) => r.trigger === 'schedule');
  const mins = last ? Math.round((Date.now() - Date.parse(last.ran_at)) / 60_000) : null;
  const autoMins = auto ? Math.round((Date.now() - Date.parse(auto.ran_at)) / 60_000) : null;
  const scheduleOk = autoMins !== null && autoMins <= 40;
  return (
    <View style={{ gap: 6, borderWidth: 1, borderColor: !scheduleOk ? c.bad : !last?.ok ? c.gold : c.border, borderRadius: 12, padding: 12 }}>
      <P style={{ color: scheduleOk ? c.good : c.bad, fontSize: 14 }}>
        {scheduleOk
          ? `✓ Running by itself — last automatic run ${autoMins} min ago (every 15 min)`
          : autoMins === null
            ? '⚠ No automatic runs yet — the 15-minute schedule isn’t set up. Run supabase/cron.sql once (see below).'
            : `⚠ Last automatic run ${autoMins} min ago — the schedule has stopped. Run supabase/cron.sql again.`}
      </P>
      {last && !last.ok ? <P style={{ color: c.gold, fontSize: 13 }}>⚠ The last run ({mins} min ago) had a problem — open recent runs.</P> : null}
      {runs.data?.length ? <Button small variant="ghost" title={open ? 'Hide recent runs' : 'Show recent runs'} onPress={() => setOpen((v) => !v)} /> : null}
      {open ? runs.data!.map((r) => (
        <View key={r.id} style={{ gap: 2 }}>
          <P muted style={{ fontSize: 12 }}>{new Date(r.ran_at).toLocaleString()} {r.ok ? '✓' : '✗'} · {r.trigger === 'schedule' ? 'automatic' : 'run by hand'}</P>
          {(r.log.length ? r.log : ['nothing to do']).slice(0, 6).map((l, i) => <P key={i} faint style={{ fontSize: 12 }}>• {l}</P>)}
        </View>
      )) : null}
    </View>
  );
}
