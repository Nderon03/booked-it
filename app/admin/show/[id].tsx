import React, { useEffect, useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { invoke, q } from '@/lib/api';
import { syncCard, type SyncSummary } from '@/lib/admin';
import { useMatches, useQuestions } from '@/lib/data';
import { parseEntrants, parseSides } from '@game/cardSpec.ts';
import { slug } from '@game/templates.ts';
import { MATCH_TYPES, isFieldMatch, isTeamElimination } from '@game/matchTypes.ts';
import { useConfirm } from '@/components/Confirm';
import type { Stipulation } from '@game/types.ts';
import { Button, Card, Chip, ErrorText, H1, H2, Input, Label, Loading, P, Row, Screen } from '@/components/ui';
import { parseLocal, toLocalInput, when } from '@/lib/format';
import { SHOW_KIND_LABEL, type QuestionRow, type Show } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, space } from '@/theme/tokens';

const STIPS: { key: Stipulation; label: string; hint: string }[] = MATCH_TYPES.slice().reverse().map((t) => ({ key: t.key, label: t.label, hint: t.hint }));

interface Outcome { id: string; key: string; state: 'settled' | 'void' | 'waiting' | 'manual'; correctOptionIds: string[]; reason?: string; suggestion?: unknown }
interface SettleResult { complete: boolean; blocked: string | null; outcomes: Outcome[]; published: boolean; players: number }

export default function AdminShow() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const show = useQuery({ queryKey: ['admin-show', id], queryFn: () => q<Show>(supabase.from('shows').select('*').eq('id', id).single()) });
  const matches = useMatches(id);
  const questions = useQuestions(id);
  const [error, setError] = useState<unknown>(null);
  const [summary, setSummary] = useState<SyncSummary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => Promise.all(['admin-show', 'matches', 'questions', 'show', 'shows', 'admin-shows'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label); setError(null);
    try { await fn(); await refresh(); } catch (e) { setError(e); } finally { setBusy(null); }
  }

  if (show.isLoading || !show.data) return <Loading />;
  const s = show.data;
  const locked = Date.parse(s.locks_at) <= Date.now();

  return (
    <Screen>
      <Stack.Screen options={{ title: SHOW_KIND_LABEL[s.kind] }} />
      <View style={{ gap: space(1) }}>
        <Label color={s.status === 'draft' ? c.gold : c.primary}>{s.status}{locked ? ' · locked' : ''}</Label>
        <H1>{s.title}</H1>
        <P muted>Locks {when(s.locks_at)}{s.taping_starts_at ? ' (taping)' : ''}</P>
      </View>

      {(s as Show & { time_confirmed?: boolean }).time_confirmed === false ? (
        <Card tone="gold">
          <H2>Start time not listed yet</H2>
          <P muted style={{ fontSize: 14 }}>WWE hasn’t published this PLE’s start time yet, so picks close at a safe early placeholder ({when(s.starts_at)}). The autopilot checks WWE.com’s schedule and event page every 15 minutes and sets it automatically as soon as it appears. Nothing to do unless you want to set it by hand.</P>
        </Card>
      ) : null}
      <ShowDetails show={s} onSaved={refresh} />

      <Card>
        <H2>{s.kind === 'futures' ? 'Futures' : 'Matches'}</H2>
        {(matches.data ?? []).map((m) => (
          <Row key={m.id} style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <P style={{ fontFamily: font.bodySemi }}>{m.name ?? m.sides.map((x) => x.label).join(' vs ')}</P>
              <P muted style={{ fontSize: 12 }}>
                key {m.key} · {m.stipulation}{m.is_title_match ? ` · ${m.title_name ?? 'title'}${m.champion_side != null ? ` (champ: ${m.sides[m.champion_side]?.label})` : ''}` : ''}{m.is_kickoff ? ' · kickoff' : ''}
                {m.stipulation === 'rumble' || s.kind === 'futures' ? ` · ${m.sides.length} names` : ''}
              </P>
            </View>
            <Button small variant="danger" title="Remove" onPress={() => run('rm', () => q(supabase.from('matches').delete().eq('id', m.id)))} />
          </Row>
        ))}
        <AddMatch show={s} count={matches.data?.length ?? 0} existingKeys={(matches.data ?? []).map((m) => m.key)} onAdded={refresh} />
      </Card>

      <Card>
        <H2>Questions ({questions.data?.length ?? 0})</H2>
        <P muted>{locked ? 'Card is locked: syncing only voids questions whose match changed. Nothing is added.' : 'Sync after any change to matches or briefcase holders. Unchanged questions keep their picks.'}</P>
        <Button title="Sync questions from matches" loading={busy === 'sync'} onPress={() => run('sync', async () => setSummary(await syncCard(s.id)))} />
        {summary ? <P muted>Added {summary.inserted} · replaced {summary.replaced} ({summary.picksCleared} picks cleared) · voided {summary.voided} · removed {summary.deleted} · kept {summary.kept}</P> : null}
        {(questions.data ?? []).map((qq) => (
          <P key={qq.id} muted style={{ fontSize: 13, textDecorationLine: qq.status === 'void' ? 'line-through' : 'none' }}>
            • {qq.prompt} {qq.admin_confirm_only ? '(confirm by hand)' : ''}{qq.derived ? ' (auto from card)' : ''}
          </P>
        ))}
        <Row style={{ flexWrap: 'wrap' }}>
          {s.status === 'draft' ? (
            <Button title="Publish card" loading={busy === 'pub'} disabled={!questions.data?.length} onPress={() => run('pub', () => q(supabase.from('shows').update({ status: 'published' }).eq('id', s.id)))} />
          ) : null}
          {!locked && s.status === 'published' ? (
            <Button variant="danger" title="Lock picks now (spoilers leaked)" loading={busy === 'lock'} onPress={() => run('lock', () => q(supabase.from('shows').update({ locked_early_at: new Date().toISOString() }).eq('id', s.id)))} />
          ) : null}
        </Row>
      </Card>

      <Suggestions showId={s.id} onChanged={refresh} />

      {s.status !== 'draft' ? <Results show={s} questions={questions.data ?? []} /> : null}

      <Card>
        <H2>Delete this show</H2>
        <P muted style={{ fontSize: 14 }}>Removes the show, its card, everyone’s picks and its scores (for test shows, or anything created by mistake). Weekly shows deleted this way aren’t recreated.</P>
        <Button small variant="danger" icon="trash-outline" title="Delete show" loading={busy === 'delete'} onPress={() => run('delete', async () => {
          const ok = await confirm({ title: 'Delete show?', message: `“${s.title}” and all its picks and scores will be removed. This can’t be undone.`, confirmLabel: 'Delete show', danger: true, icon: 'trash-outline' });
          if (!ok) return;
          if ((s as Show & { auto_managed?: boolean }).auto_managed) await q(supabase.from('shows').update({ cancelled: true, cancel_reason: 'Deleted by admin' }).eq('id', s.id));
          else await q(supabase.from('shows').delete().eq('id', s.id));
          router.replace('/admin');
        })} />
      </Card>
      <ErrorText error={error} />
    </Screen>
  );
}

function ShowDetails({ show, onSaved }: { show: Show; onSaved: () => void }) {
  const [title, setTitle] = useState(show.title);
  const [start, setStart] = useState(toLocalInput(show.starts_at));
  const [end, setEnd] = useState(toLocalInput(show.ends_at));
  const [taping, setTaping] = useState(toLocalInput(show.taping_starts_at));
  const [page, setPage] = useState((show as Show & { source_page?: string | null }).source_page ?? '');
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { setTitle(show.title); setStart(toLocalInput(show.starts_at)); setEnd(toLocalInput(show.ends_at)); setTaping(toLocalInput(show.taping_starts_at)); }, [show]);
  async function save() {
    setError(null);
    const a = parseLocal(start), b = parseLocal(end), t = taping.trim() ? parseLocal(taping) : null;
    if (!a || !b || (taping.trim() && !t)) return setError(new Error('Times must look like 2027-01-31 19:00'));
    try {
      await q(supabase.from('shows').update({ title: title.trim(), starts_at: a, ends_at: b, taping_starts_at: t, time_confirmed: true, source_page: page.trim() ? page.trim().replace(/^https?:\/\/(www\.)?wwe\.com/, '') : null }).eq('id', show.id));
      onSaved();
    } catch (e) { setError(e); }
  }
  return (
    <Card>
      <H2>Details</H2>
      <Input label="Title" value={title} onChangeText={setTitle} />
      <Input label="Bell (local)" value={start} onChangeText={setStart} />
      <Input label="Ends (local), results are checked after this" value={end} onChangeText={setEnd} />
      <Input label="Taping starts (pre-taped only; picks lock then)" value={taping} onChangeText={setTaping} placeholder="leave empty for live" />
      <Input label="WWE.com page (announcements are read from here)" value={page} onChangeText={setPage} placeholder="/shows/raw/2026-11-30" autoCapitalize="none" />
      <Button small variant="secondary" title="Save details" onPress={save} />
      <ErrorText error={error} />
    </Card>
  );
}

function AddMatch({ show, count, existingKeys, onAdded }: { show: Show; count: number; existingKeys: string[]; onAdded: () => void }) {
  const futures = show.kind === 'futures';
  const [stip, setStip] = useState<Stipulation>('standard');
  const [name, setName] = useState('');
  const [sides, setSides] = useState('');
  const [titleMatch, setTitleMatch] = useState(false);
  const [titleName, setTitleName] = useState('');
  const [champ, setChamp] = useState<number | null>(null);
  const [kickoff, setKickoff] = useState(false);
  const [mirrorShow, setMirrorShow] = useState<string | null>(null);
  const [mirrorKey, setMirrorKey] = useState('');
  const [error, setError] = useState<unknown>(null);
  const ples = useQuery({ queryKey: ['ples'], enabled: futures, queryFn: () => q<Show[]>(supabase.from('shows').select('*').eq('kind', 'ple').order('starts_at')) });
  const list = futures || isFieldMatch(stip);

  async function add() {
    setError(null);
    const parsed = list ? parseEntrants(sides) : parseSides(sides);
    if (!futures && !list && parsed.length < 2) return setError(new Error('Enter at least two sides, e.g. "Alpha vs Bravo" or "Alpha & Bravo vs Charlie & Delta"'));
    if (list && parsed.length < 2) return setError(new Error('Enter at least two names, one per line'));
    if (!futures && titleMatch && stip !== 'rumble' && champ === null) return setError(new Error('Tap which side is the champion (needed to read “A def. B” results correctly)'));
    let key = slug(name || parsed.map((p) => p.label).join(' vs ')).slice(0, 40) || `m${count + 1}`;
    while (existingKeys.includes(key)) key = `${key}-2`;
    try {
      await q(supabase.from('matches').insert({
        show_id: show.id, key, sort: count, stipulation: futures ? 'standard' : stip, name: name.trim() || null, sides: parsed,
        is_title_match: titleMatch, title_name: titleMatch ? titleName.trim() || null : null, champion_side: titleMatch && champ !== null && champ < parsed.length ? champ : null, is_kickoff: kickoff,
        mirror_show_id: futures ? mirrorShow : null, mirror_question_key: futures ? mirrorKey.trim() || null : null,
      }));
      setName(''); setSides(''); setTitleMatch(false); setTitleName(''); setChamp(null); setKickoff(false); setMirrorKey('');
      onAdded();
    } catch (e) { setError(e); }
  }

  return (
    <View style={{ gap: space(3), borderTopWidth: 1, borderTopColor: c.border, paddingTop: space(3) }}>
      <Label>{futures ? 'Add a future' : 'Add a confirmed match'}</Label>
      {!futures ? <Row style={{ flexWrap: 'wrap' }}>{STIPS.map((x) => <Chip key={x.key} label={x.label} active={stip === x.key} onPress={() => setStip(x.key)} />)}</Row> : null}
      {!futures ? <P muted style={{ fontSize: 13 }}>Asks: {STIPS.find((x) => x.key === stip)?.hint}{isTeamElimination(stip) ? ', list each team’s members, e.g. “Team Cena (A & B & C & D & E) vs Team Punk (F & G & H & I & J)”' : ''}</P> : null}
      <Input label={futures ? 'Question' : 'Match name (optional; needed for a Rumble)'} value={name} onChangeText={setName} placeholder={futures ? "Who wins the men's Royal Rumble?" : stip === 'rumble' ? "Men's Royal Rumble" : stip === 'mitb_ladder' ? "Men's Money in the Bank" : 'optional'} />
      <Input
        label={list ? (futures ? 'Candidates, one per line ("Someone else" is added)' : 'Everyone in it, one per line') : 'Sides'}
        value={sides}
        onChangeText={setSides}
        multiline={list}
        placeholder={list ? 'Name one\nName two' : 'Alpha vs Bravo   ·   The Crew (Ace & Max) vs Leo & Kai'}
      />
      {futures ? (
        <>
          <Label>Settles from this event</Label>
          <Row style={{ flexWrap: 'wrap' }}>{(ples.data ?? []).map((p) => <Chip key={p.id} label={p.title} active={mirrorShow === p.id} onPress={() => setMirrorShow(p.id)} />)}</Row>
          <Input label="…its question key (match key + :winner)" value={mirrorKey} onChangeText={setMirrorKey} placeholder="mens-royal-rumble:winner" autoCapitalize="none" />
        </>
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <P>Title on the line</P>
            <Switch value={titleMatch} onValueChange={setTitleMatch} trackColor={{ true: c.primary, false: c.surfaceAlt }} />
          </Row>
          {titleMatch ? <Input value={titleName} onChangeText={setTitleName} placeholder="World Heavyweight Championship" /> : null}
          {titleMatch && !list && sides.trim() ? (
            <>
              <Label>Who is the champion going in?</Label>
              <Row style={{ flexWrap: 'wrap' }}>{parseSides(sides).map((sd, i) => <Chip key={i} label={sd.label} active={champ === i} onPress={() => setChamp(i)} />)}</Row>
            </>
          ) : null}
          <Row style={{ justifyContent: 'space-between' }}>
            <P>Kickoff / pre-show</P>
            <Switch value={kickoff} onValueChange={setKickoff} trackColor={{ true: c.primary, false: c.surfaceAlt }} />
          </Row>
        </>
      )}
      <Button small title={futures ? 'Add future' : 'Add match'} onPress={add} disabled={!sides.trim()} />
      <ErrorText error={error} />
    </View>
  );
}

/** The latest report from each site (admin decisions left out). */
function latestPerSource<T extends { source: string; is_admin: boolean; created_at: string }>(rs: T[]): T[] {
  const by = new Map<string, T>();
  for (const r of rs) if (!r.is_admin && (!by.has(r.source) || by.get(r.source)!.created_at <= r.created_at)) by.set(r.source, r);
  return [...by.values()];
}

function Results({ show, questions }: { show: Show; questions: QuestionRow[] }) {
  const { userId } = useAuth();
  const [urls, setUrls] = useState(show.result_source_urls.join('\n'));
  const [result, setResult] = useState<SettleResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [force, setForce] = useState(false);
  const reports = useQuery({
    queryKey: ['reports', show.id, result],
    enabled: questions.length > 0,
    queryFn: () => q<{ id: string; question_id: string; source: string; answer: unknown; evidence: string | null; is_admin: boolean; created_at: string }[]>(
      supabase.from('result_reports').select('*').in('question_id', questions.map((x) => x.id)).order('created_at'),
    ),
  });

  async function call(action: 'collect' | 'preview' | 'settle') {
    setBusy(action); setError(null);
    try {
      if (action === 'collect') await invoke('settle-card', { show_id: show.id, action });
      setResult(await invoke<SettleResult>('settle-card', { show_id: show.id, action: action === 'settle' ? 'settle' : 'preview', force }));
    } catch (e) { setError(e); } finally { setBusy(null); }
  }
  async function decide(questionId: string, answer: string[] | 'void') {
    setError(null);
    try {
      await q(supabase.from('result_reports').insert({ question_id: questionId, source: 'admin', answer, is_admin: true, evidence: 'Confirmed by admin', created_by: userId }));
      setResult(await invoke<SettleResult>('settle-card', { show_id: show.id, action: 'preview', force }));
    } catch (e) { setError(e); }
  }
  async function saveUrls() {
    const list = urls.split('\n').map((u) => u.trim()).filter((u) => /^https?:\/\//.test(u));
    await q(supabase.from('shows').update({ result_source_urls: list }).eq('id', show.id));
  }

  const label = (qq: QuestionRow, ids: unknown) => (Array.isArray(ids) ? ids.map((i) => qq.options.find((o) => o.id === i)?.label ?? '?').join(' + ') : ids === 'void' ? 'Void' : 'Unsure');

  return (
    <Card>
      <H2>Results</H2>
      <P muted>Two sites that agree settle a question straight away. One clear site settles it 2 hours after the show if nobody disagrees (WWE.com counts at once). A site that can't tell is ignored if another is clear. Disagreements come to you, with each site's words side by side. After results go out, sites are re-checked for 2 days and any change is flagged to you.</P>
      <Input label="Results pages (one URL per line)" value={urls} onChangeText={setUrls} multiline autoCapitalize="none" />
      <Button small variant="secondary" title="Save sources" onPress={saveUrls} />
      <Row style={{ flexWrap: 'wrap' }}>
        <Button small title="Collect from sources" loading={busy === 'collect'} onPress={() => call('collect')} />
        <Button small variant="secondary" title="Check status" loading={busy === 'preview'} onPress={() => call('preview')} />
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <P muted>Skip the 45-minute cool-down</P>
        <Switch value={force} onValueChange={setForce} trackColor={{ true: c.primary, false: c.surfaceAlt }} />
      </Row>
      {result ? (
        <>
          <P style={{ color: result.complete ? c.good : c.gold }}>{result.published ? `Published: ${result.players} players scored.` : result.complete ? 'Ready to publish.' : result.blocked}</P>
          {result.outcomes.map((o) => {
            const qq = questions.find((x) => x.id === o.id);
            if (!qq) return null;
            const rs = (reports.data ?? []).filter((r) => r.question_id === o.id);
            return (
              <View key={o.id} style={{ gap: space(2), borderTopWidth: 1, borderTopColor: c.border, paddingTop: space(3) }}>
                <P style={{ fontFamily: font.bodySemi }}>{qq.prompt}</P>
                <Label color={o.state === 'settled' ? c.good : o.state === 'void' ? c.muted : o.state === 'manual' ? c.bad : c.gold}>
                  {o.state === 'settled' ? `✓ ${label(qq, o.correctOptionIds)}` : o.state === 'void' ? `Void: ${o.reason ?? ''}` : o.state === 'manual' ? `Needs you: ${o.reason}` : `Waiting: ${o.reason}`}
                </Label>
                {o.state === 'manual' && o.reason === 'Sources disagree' ? (
                  <View style={{ gap: space(2) }}>
                    {latestPerSource(rs).filter((r) => r.answer !== null).map((r) => (
                      <View key={r.id} style={{ gap: space(1), padding: space(3), borderRadius: 10, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
                        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                          <P style={{ fontFamily: font.bodySemi, fontSize: 13 }}>{r.source.replace(/^source:/, '')} says: {label(qq, r.answer)}</P>
                          <Button small variant="secondary" title="Use this" onPress={() => decide(qq.id, r.answer as string[] | 'void')} />
                        </Row>
                        {r.evidence ? <P muted style={{ fontSize: 12 }}>“{r.evidence}”</P> : null}
                      </View>
                    ))}
                  </View>
                ) : (
                  rs.map((r) => <P key={r.id} muted style={{ fontSize: 12 }}>{r.source}: {label(qq, r.answer)}{r.evidence ? `, “${r.evidence}”` : ''}</P>)
                )}
                <Row style={{ flexWrap: 'wrap' }}>
                  {qq.options.map((op) => {
                    const on = o.correctOptionIds.includes(op.id);
                    // ties (most eliminations): tapping adds/removes a name from the answer
                    const next = qq.multi_correct ? (on ? o.correctOptionIds.filter((x) => x !== op.id) : [...o.correctOptionIds, op.id]) : [op.id];
                    return <Chip key={op.id} label={op.label} active={on} onPress={() => (next.length ? decide(qq.id, next) : undefined)} />;
                  })}
                  <Chip label="Void" color={c.bad} active={o.state === 'void'} onPress={() => decide(qq.id, 'void')} />
                </Row>
              </View>
            );
          })}
          <Button title={show.status === 'settled' ? 'Publish correction (rescores everything)' : 'Publish results & scores'} loading={busy === 'settle'} disabled={!result.complete} onPress={() => call('settle')} />
        </>
      ) : null}
      <ErrorText error={error} />
    </Card>
  );
}

interface Suggestion { id: string; headline: string; source_url: string; kind: string; status: string; reason: string | null; parsed: { type: string; sides?: { label: string; names: string[] }[]; stipulation?: string; titleName?: string | null; championSide?: number | null } | null }

/** Announcements read from WWE.com: what was added automatically, and what needs a tap. */
function Suggestions({ showId, onChanged }: { showId: string; onChanged: () => void }) {
  const list = useQuery({ queryKey: ['suggestions', showId], queryFn: () => q<Suggestion[]>(supabase.from('match_suggestions').select('*').eq('show_id', showId).order('created_at')) });
  const [error, setError] = useState<unknown>(null);
  const items = (list.data ?? []).filter((x) => x.status !== 'ignored');
  if (!items.length) return null;

  async function decide(sg: Suggestion, accept: boolean) {
    setError(null);
    try {
      if (accept && sg.parsed?.type === 'match' && sg.parsed.sides) {
        const { data: ms } = await supabase.from('matches').select('key').eq('show_id', showId);
        const keys = (ms ?? []).map((m) => m.key);
        let key = slug(sg.parsed.sides.map((x) => x.label).join(' vs ')).slice(0, 40) || 'match';
        while (keys.includes(key)) key = `${key}-2`;
        await q(supabase.from('matches').insert({ show_id: showId, key, sort: keys.length, stipulation: sg.parsed.stipulation ?? 'standard', sides: sg.parsed.sides, title_name: sg.parsed.titleName ?? null, is_title_match: !!sg.parsed.titleName, champion_side: sg.parsed.championSide ?? null, source_url: sg.source_url }));
        await syncCard(showId);
      }
      await q(supabase.from('match_suggestions').update({ status: accept ? 'accepted' : 'rejected', decided_at: new Date().toISOString() }).eq('id', sg.id));
      list.refetch();
      onChanged();
    } catch (e) { setError(e); }
  }

  return (
    <Card>
      <H2>From WWE.com</H2>
      {items.map((sg) => (
        <View key={sg.id} style={{ gap: space(1.5), borderTopWidth: 1, borderTopColor: c.border, paddingTop: space(3) }}>
          <P style={{ fontFamily: font.bodySemi }}>{sg.headline}</P>
          <Label color={sg.status === 'pending' ? c.gold : sg.status === 'rejected' ? c.muted : c.good}>
            {sg.status === 'auto_added' ? 'Added automatically' : sg.status === 'accepted' ? 'Added by you' : sg.status === 'rejected' ? 'Ignored' : `Needs you: ${sg.reason ?? 'check it'}`}
          </Label>
          {sg.parsed?.type === 'match' && sg.parsed.sides ? <P muted style={{ fontSize: 13 }}>Read as: {sg.parsed.sides.map((x) => x.label).join(' vs ')}{sg.parsed.titleName ? ` · ${sg.parsed.titleName}` : ''}</P> : null}
          {sg.status === 'pending' ? (
            <Row>
              {sg.parsed?.type === 'match' ? <Button small title="Add to card" onPress={() => decide(sg, true)} /> : null}
              <Button small variant="secondary" title={sg.parsed?.type === 'match' ? 'Ignore' : 'Not a match, ignore'} onPress={() => decide(sg, false)} />
            </Row>
          ) : null}
        </View>
      ))}
      <P faint style={{ fontSize: 12.5 }}>Anything unclear can also be added by hand with “Add a confirmed match” above.</P>
      <ErrorText error={error} />
    </Card>
  );
}
