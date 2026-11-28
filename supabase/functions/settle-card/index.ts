// Results + settlement for a show. Thin I/O around the pure game code in ../_shared/game.
//
// POST { show_id, action }   (admin JWT, or the service-role key for the scheduler)
//   action "preview" — where every question stands (settled / waiting / needs you), writes nothing
//   action "collect" — read the show's results pages, store each source's answers as reports
//   action "settle"  — publish answers + scores if every question is resolved (and cool-down passed)
//   action "auto"    — scheduler: collect + settle every show that ended in the last 24h
//   force: true      — skip the cool-down (admin only)
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { settleShow } from '../_shared/game/settle.ts';
import { settleInputFromRows, settlementPayload } from '../_shared/game/fromRows.ts';
import { parseResults } from '../_shared/game/parser.ts';
import type { KnownAnswer } from '../_shared/game/derive.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (code: string, message: string, status = 400) => json({ error: { code, message } }, status);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  let actor: string | null = null;
  if (token !== serviceKey) {
    const { data: u } = await db.auth.getUser(token);
    if (!u.user) return fail('unauthorised', 'Sign in first', 401);
    const { data: p } = await db.from('profiles').select('is_admin').eq('id', u.user.id).single();
    if (!p?.is_admin) return fail('forbidden', 'Admins only', 403);
    actor = u.user.id;
  }

  const body = await req.json().catch(() => ({}));
  const action = body.action ?? 'preview';
  try {
    if (action === 'auto') {
      const since = new Date(Date.now() - 24 * 3600_000).toISOString();
      const { data: shows } = await db.from('shows').select('id').eq('status', 'published').lte('ends_at', new Date().toISOString()).gte('ends_at', since);
      const results = [];
      for (const s of shows ?? []) {
        await collect(db, s.id);
        results.push({ show_id: s.id, ...(await settle(db, s.id, null, false, true)) });
      }
      return json({ results });
    }
    if (!body.show_id) return fail('bad_request', 'show_id is required');
    if (action === 'collect') return json(await collect(db, body.show_id));
    if (action === 'preview') return json(await settle(db, body.show_id, actor, !!body.force, false));
    if (action === 'settle') return json(await settle(db, body.show_id, actor, !!body.force, true));
    return fail('bad_request', `Unknown action ${action}`);
  } catch (e) {
    return fail('server_error', String((e as Error).message ?? e), 500);
  }
});

async function load(db: SupabaseClient, showId: string) {
  const { data: show, error } = await db.from('shows').select('*').eq('id', showId).single();
  if (error || !show) throw new Error('Show not found');
  const { data: questions } = await db.from('questions').select('*').eq('show_id', showId).order('sort');
  const qids = (questions ?? []).map((q) => q.id);
  const [{ data: options }, { data: reports }, { data: picks }, { data: matches }] = await Promise.all([
    db.from('options').select('*').in('question_id', qids.length ? qids : ['00000000-0000-0000-0000-000000000000']),
    db.from('result_reports').select('*').in('question_id', qids.length ? qids : ['00000000-0000-0000-0000-000000000000']),
    db.from('picks').select('*').eq('show_id', showId),
    db.from('matches').select('*').eq('show_id', showId),
  ]);
  return { show, questions: questions ?? [], options: options ?? [], reports: reports ?? [], picks: picks ?? [], matches: matches ?? [] };
}

/** Read each results page, keep only answers that map onto this card's options. */
async function collect(db: SupabaseClient, showId: string) {
  const { show, questions, options, matches, reports } = await load(db, showId);
  const pq = questions.map((q) => ({ id: q.id, kind: q.kind, matchKey: q.match_key, options: options.filter((o) => o.question_id === q.id).map((o) => ({ id: o.id, key: o.key, label: o.label, isCatchAll: o.is_catch_all })) }));
  const pm = matches.map((m) => ({ key: m.key, sides: m.sides, name: m.name, stipulation: m.stipulation }));
  const out: { source: string; answers: number; error?: string }[] = [];
  for (const pageUrl of show.result_source_urls ?? []) {
    const source = `source:${new URL(pageUrl).hostname}`;
    try {
      const res = await fetch(pageUrl, { headers: { 'User-Agent': 'BookedItResultsBot/0.1' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = htmlToText(await res.text());
      const parsed = parseResults(text, pq, pm);
      const rows = parsed
        .filter((p) => {
          // skip if this source already said exactly this
          const prev = reports.filter((r) => r.question_id === p.questionId && r.source === source).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
          return !prev || JSON.stringify(prev.answer) !== JSON.stringify(p.answer);
        })
        .map((p) => ({ question_id: p.questionId, source, answer: p.answer, evidence: p.evidence.slice(0, 500) }));
      if (rows.length) await db.from('result_reports').insert(rows);
      out.push({ source, answers: parsed.length });
    } catch (e) {
      out.push({ source, answers: 0, error: String((e as Error).message ?? e) });
    }
  }
  return { collected: out };
}

async function settle(db: SupabaseClient, showId: string, actor: string | null, force: boolean, write: boolean) {
  const { show, questions, options, reports, picks } = await load(db, showId);

  // futures: answers of the event questions they mirror
  const mirrored = new Map<string, KnownAnswer>();
  const mirrorIds = questions.map((q) => q.mirror_of).filter(Boolean);
  if (mirrorIds.length) {
    const { data: src } = await db.from('questions').select('id, status, correct_option_ids, show_id').in('id', mirrorIds);
    const { data: srcOpts } = await db.from('options').select('id, key, label, question_id').in('question_id', mirrorIds);
    const { data: srcShows } = await db.from('shows').select('id, status').in('id', (src ?? []).map((s) => s.show_id));
    for (const s of src ?? []) {
      const settled = srcShows?.find((x) => x.id === s.show_id)?.status === 'settled';
      const opts = (srcOpts ?? []).filter((o) => s.correct_option_ids.includes(o.id));
      mirrored.set(s.id, {
        state: !settled ? 'waiting' : s.status === 'void' ? 'void' : 'settled',
        correctKeys: opts.map((o) => o.key),
        correctLabels: opts.map((o) => o.label),
      });
    }
  }

  // groups: everyone who was ever in a group that has someone with a pick on this show
  const pickers = [...new Set(picks.map((p) => p.user_id))];
  const { data: mships } = pickers.length ? await db.from('memberships').select('group_id').in('user_id', pickers) : { data: [] };
  const groupIds = [...new Set((mships ?? []).map((m) => m.group_id))];
  const { data: allMembers } = groupIds.length ? await db.from('memberships').select('*').in('group_id', groupIds) : { data: [] };

  const input = settleInputFromRows({ show, questions, options, reports, picks, memberships: allMembers ?? [], mirrored, now: new Date(), force });
  const out = settleShow(input);

  if (write && out.complete) {
    const wasSettled = show.status === 'settled';
    if (wasSettled && Date.now() > Date.parse(show.ends_at) + 7 * 86400_000) throw new Error('Results are final (correction window closed)');
    const payload = settlementPayload(out);
    const { error } = await db.rpc('apply_settlement', { p_show: showId, p_questions: payload.questions, p_scores: payload.scores, p_actor: actor });
    if (error) throw new Error(error.message);
    await notify(db, pickers, wasSettled ? `Scores corrected for ${show.title}` : `Results are in for ${show.title}`, showId);
  }
  return { complete: out.complete, blocked: out.blocked, outcomes: out.outcomes, published: write && out.complete, players: new Set(out.scores.map((s) => s.userId)).size };
}

/** Spoiler-safe push: never includes a result. */
async function notify(db: SupabaseClient, userIds: string[], title: string, showId: string) {
  if (!userIds.length) return;
  const { data } = await db.from('profiles').select('push_token').in('id', userIds).not('push_token', 'is', null);
  const messages = (data ?? []).map((p) => ({ to: p.push_token, title, body: 'Tap to reveal — no spoilers until you do.', data: { url: `/show/${showId}` } }));
  for (let i = 0; i < messages.length; i += 100) {
    await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(messages.slice(i, i + 100)) }).catch(() => {});
  }
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h\d|tr|br)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ');
}
