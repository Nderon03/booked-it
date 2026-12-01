// Server-side I/O shared by the settle-card and autopilot Edge Functions (Deno).
// All decisions are made by the pure, tested code in ./game and ./auto; this file only reads and writes.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { settleShow } from './game/settle.ts';
import { settleInputFromRows, settlementPayload } from './game/fromRows.ts';
import { htmlToText, parseResults } from './game/parser.ts';
import { showQuestions, slug } from './game/templates.ts';
import { planCardUpdate, type PlanAction } from './game/cardPlan.ts';
import { specFromRows } from './game/cardSpec.ts';
import type { QuestionDef } from './game/types.ts';
import type { KnownAnswer } from './game/derive.ts';
import { storylineActions } from './auto/storyline.ts';
import { runningOrder } from './auto/order.ts';

export const UA = 'BookedItBot/0.2 (+fan prediction game; results checker)';
const NIL = '00000000-0000-0000-0000-000000000000';

export async function fetchText(url: string, timeoutMs = 15000): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

export async function load(db: SupabaseClient, showId: string) {
  const { data: show, error } = await db.from('shows').select('*').eq('id', showId).single();
  if (error || !show) throw new Error('Show not found');
  const { data: questions } = await db.from('questions').select('*').eq('show_id', showId).order('sort');
  const qids = (questions ?? []).map((q) => q.id);
  const [{ data: options }, { data: reports }, { data: picks }, { data: matches }] = await Promise.all([
    db.from('options').select('*').in('question_id', qids.length ? qids : [NIL]),
    db.from('result_reports').select('*').in('question_id', qids.length ? qids : [NIL]),
    db.from('picks').select('*').eq('show_id', showId),
    db.from('matches').select('*').eq('show_id', showId).order('sort'),
  ]);
  return { show, questions: questions ?? [], options: options ?? [], reports: reports ?? [], picks: picks ?? [], matches: matches ?? [] };
}

// ── results ─────────────────────────────────────────────────────────────────────────────────
/** Read each results page; keep only answers that map onto this card's options. */
export async function collect(db: SupabaseClient, showId: string) {
  const { show, questions, options, matches, reports } = await load(db, showId);
  const pq = questions.map((q) => ({ id: q.id, kind: q.kind, prompt: q.prompt, matchKey: q.match_key, options: options.filter((o) => o.question_id === q.id).map((o) => ({ id: o.id, key: o.key, label: o.label, isCatchAll: o.is_catch_all })) }));
  const pm = matches.map((m) => ({ key: m.key, sides: m.sides, name: m.name, stipulation: m.stipulation, championSide: m.champion_side }));
  const out: { source: string; answers: number; error?: string }[] = [];
  for (const pageUrl of show.result_source_urls ?? []) {
    const source = `source:${new URL(pageUrl).hostname}`;
    try {
      const text = htmlToText(await fetchText(pageUrl));
      const parsed = parseResults(text, pq, pm, { showDate: show.starts_at });
      // the card follows the real running order once a results page reports the show
      const running = runningOrder(text, matches.map((m) => ({ key: m.key, sort: m.sort, name: m.name, sides: m.sides })));
      if (running) for (const m of matches) { const want = running.get(m.key); if (want && want !== m.sort) { await db.from('matches').update({ sort: want }).eq('id', m.id); m.sort = want; } }
      const rows = parsed
        .filter((p) => {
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

export async function settle(db: SupabaseClient, showId: string, actor: string | null, force: boolean, write: boolean) {
  const { show, questions, options, reports, picks, matches } = await load(db, showId);

  const mirrored = new Map<string, KnownAnswer>();
  const mirrorIds = questions.map((q) => q.mirror_of).filter(Boolean);
  if (mirrorIds.length) {
    const { data: src } = await db.from('questions').select('id, status, correct_option_ids, show_id').in('id', mirrorIds);
    const { data: srcOpts } = await db.from('options').select('id, key, label, question_id').in('question_id', mirrorIds);
    const { data: srcShows } = await db.from('shows').select('id, status').in('id', (src ?? []).map((s) => s.show_id));
    for (const s of src ?? []) {
      const settled = srcShows?.find((x) => x.id === s.show_id)?.status === 'settled';
      const opts = (srcOpts ?? []).filter((o) => s.correct_option_ids.includes(o.id));
      mirrored.set(s.id, { state: !settled ? 'waiting' : s.status === 'void' ? 'void' : 'settled', correctKeys: opts.map((o) => o.key), correctLabels: opts.map((o) => o.label) });
    }
  }

  const pickers = [...new Set(picks.map((p) => p.user_id))];
  const { data: mships } = pickers.length ? await db.from('memberships').select('group_id').in('user_id', pickers) : { data: [] };
  const groupIds = [...new Set((mships ?? []).map((m) => m.group_id))];
  const { data: allMembers } = groupIds.length ? await db.from('memberships').select('*').in('group_id', groupIds) : { data: [] };

  const out = settleShow(settleInputFromRows({ show, questions, options, reports, picks, memberships: allMembers ?? [], mirrored, now: new Date(), force }));

  if (write && out.complete) {
    const wasSettled = show.status === 'settled';
    if (wasSettled && Date.now() > Date.parse(show.ends_at) + 7 * 86400_000) throw new Error('Results are final (correction window closed)');
    const payload = settlementPayload(out);
    const { error } = await db.rpc('apply_settlement', { p_show: showId, p_questions: payload.questions, p_scores: payload.scores, p_actor: actor });
    if (error) throw new Error(error.message);
    await updateStoryline(db, showId, matches);
    await push(db, { users: pickers }, wasSettled ? `Scores corrected for ${show.title}` : `Results are in for ${show.title}`, 'Tap to reveal — no spoilers until you do.', `/show/${showId}`);
  }
  return { complete: out.complete, blocked: out.blocked, outcomes: out.outcomes, published: write && out.complete, players: new Set(out.scores.map((s) => s.userId)).size };
}

/** Champions and briefcases follow the settled answers. */
async function updateStoryline(db: SupabaseClient, showId: string, matches: Record<string, unknown>[]) {
  const { data: qs } = await db.from('questions').select('*').eq('show_id', showId);
  const { data: opts } = await db.from('options').select('id, key, label, question_id').in('question_id', (qs ?? []).map((q) => q.id).concat([NIL]));
  const { data: story } = await db.from('storyline').select('*').eq('active', true);
  const { data: show } = await db.from('shows').select('starts_at').eq('id', showId).single();
  const settled = (qs ?? []).map((q) => {
    const correct = (opts ?? []).filter((o) => q.correct_option_ids.includes(o.id));
    return { key: q.key, kind: q.kind, matchKey: q.match_key, status: q.status, correctKeys: correct.map((o) => o.key), correctLabels: correct.map((o) => o.label) };
  });
  const sm = matches.map((m: any) => ({ key: m.key, titleName: m.title_name, isTitleMatch: m.is_title_match, championSide: m.champion_side, sides: m.sides }));
  const since = show?.starts_at?.slice(0, 10) ?? null;
  for (const a of storylineActions(settled, sm, story ?? [])) {
    if (a.type === 'new_champion') {
      if (a.endIds.length) await db.from('storyline').update({ active: false, updated_at: new Date().toISOString() }).in('id', a.endIds);
      await db.from('storyline').insert({ kind: 'champion', title: a.title, holder: a.holder, since, active: true, auto: true });
    } else if (a.type === 'seed_champion') {
      await db.from('storyline').insert({ kind: 'champion', title: a.title, holder: a.holder, since, active: true, auto: true });
    } else if (a.type === 'briefcase_used') {
      await db.from('storyline').update({ active: false, updated_at: new Date().toISOString() }).eq('id', a.id);
    }
    await db.from('audit_log').insert({ action: `storyline:${a.type}`, show_id: showId, details: a });
  }
}

// ── card sync (same rules as the admin button) ──────────────────────────────────────────────
export async function syncCard(db: SupabaseClient, showId: string) {
  const { data: show } = await db.from('shows').select('*').eq('id', showId).single();
  const { data: matches } = await db.from('matches').select('*').eq('show_id', showId).order('sort');
  const { data: storyline } = await db.from('storyline').select('*').eq('active', true);
  const { data: existing } = await db.from('questions').select('*, options(*)').eq('show_id', showId);
  const generated = showQuestions(specFromRows(show.kind, matches ?? [], storyline ?? []));
  const locked = Date.parse(show.locks_at) <= Date.now();
  const plan = planCardUpdate(
    (existing ?? []).map((e: any) => ({ id: e.id, key: e.key, status: e.status, optionLabels: [...e.options].sort((a: any, b: any) => a.sort - b.sort).map((o: any) => o.label) })),
    generated,
    locked,
    new Map((existing ?? []).map((e: any) => [e.key, e.prompt])),
  );
  const sortOf = new Map(generated.map((g, i) => [g.key, i]));
  const changed: PlanAction['type'][] = [];
  for (const a of plan) {
    if (a.type === 'keep') {
      const def = generated.find((g) => g.key === a.key);
      // rules can change (e.g. cash-ins are now read from results): keep the question, follow the rule
      await db.from('questions').update({ sort: sortOf.get(a.key) ?? 0, ...(a.updatePrompt ? { prompt: a.updatePrompt } : {}), ...(def ? { admin_confirm_only: def.adminConfirmOnly } : {}) }).eq('id', a.id);
      continue;
    }
    changed.push(a.type);
    if (a.type === 'insert') await insertQuestion(db, showId, a.def, sortOf.get(a.def.key) ?? 0);
    if (a.type === 'replace') {
      await db.from('questions').delete().eq('id', a.id);
      await insertQuestion(db, showId, a.def, sortOf.get(a.def.key) ?? 0);
    }
    if (a.type === 'void') await db.from('questions').update({ status: 'void', void_reason: a.reason, resolved_by: 'card-change', correct_option_ids: [] }).eq('id', a.id);
    if (a.type === 'delete') await db.from('questions').delete().eq('id', a.id);
  }
  return { changed: changed.length, replaced: changed.filter((t) => t === 'replace').length, inserted: changed.filter((t) => t === 'insert').length };
}

async function insertQuestion(db: SupabaseClient, showId: string, d: QuestionDef, sort: number) {
  const { data: row, error } = await db
    .from('questions')
    .insert({ show_id: showId, key: d.key, match_key: d.matchKey ?? null, kind: d.kind, prompt: d.prompt, sort, lockable: d.lockable, admin_confirm_only: d.adminConfirmOnly, multi_correct: !!d.multiCorrect, early_bonus: !!d.earlyBonus, derived: d.derived ?? null })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  await db.from('options').insert(d.options.map((o, i) => ({ question_id: row!.id, key: o.key, label: o.label, points: o.points, lock_penalty: o.lockPenalty, is_catch_all: !!o.isCatchAll, sort: i })));
}

export function matchKeyFor(sides: { label: string }[], existing: string[]): string {
  let key = slug(sides.map((s) => s.label).join(' vs ')).slice(0, 40) || 'match';
  while (existing.includes(key)) key = `${key}-2`;
  return key;
}

// ── notifications (spoiler-safe; each key is sent once) ─────────────────────────────────────
type Audience = { users: string[] } | { all: true } | { admins: true };

export async function once(db: SupabaseClient, key: string): Promise<boolean> {
  const { error } = await db.from('notification_log').insert({ key });
  return !error; // a duplicate key means it was already sent
}

export async function push(db: SupabaseClient, to: Audience, title: string, body: string, url: string) {
  let q = db.from('profiles').select('id, push_token, web_push').or('push_token.not.is.null,web_push.not.is.null');
  if ('users' in to) {
    if (!to.users.length) return;
    q = q.in('id', to.users);
  }
  if ('admins' in to) q = q.eq('is_admin', true);
  const { data } = await q;
  const rows = data ?? [];
  // phones (Expo push)
  const messages = rows.filter((p) => p.push_token).map((p) => ({ to: p.push_token, title, body, data: { url } }));
  for (let i = 0; i < messages.length; i += 100) {
    await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(messages.slice(i, i + 100)) }).catch(() => {});
  }
  // web / home-screen app (Web Push) — only when the VAPID keys are set as function secrets
  const web = rows.filter((p) => p.web_push);
  if (web.length) await sendWebPush(db, web as { id: string; web_push: unknown }[], { title, body, url });
}

async function sendWebPush(db: SupabaseClient, rows: { id: string; web_push: unknown }[], payload: { title: string; body: string; url: string }) {
  const env = (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env;
  const pub = env?.get('VAPID_PUBLIC_KEY');
  const priv = env?.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return; // reminders on the web are switched off until the keys are added
  try {
    const webpush = (await import('npm:web-push@3.6.7')).default;
    webpush.setVapidDetails(env?.get('VAPID_SUBJECT') ?? 'mailto:admin@bookedit.app', pub, priv);
    for (const r of rows) {
      try {
        await webpush.sendNotification(r.web_push, JSON.stringify(payload), { TTL: 3600 });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.from('profiles').update({ web_push: null }).eq('id', r.id); // unsubscribed / expired
      }
    }
  } catch (e) {
    console.error('web push unavailable', (e as Error).message);
  }
}

// ── server-to-server calls (the 15-minute schedule) ─────────────────────────────────────────
/**
 * Is this request from the server itself (the 15-minute schedule)? Accepts the function's own
 * service key, and otherwise any genuine server key for this project — legacy service_role (eyJ…)
 * or the newer secret keys (sb_secret_…) — checked by asking Supabase Auth to list users with it,
 * which only a server key is allowed to do. A player's sign-in token fails that check.
 */
export async function isServerKey(token: string, url: string, serviceKey: string): Promise<boolean> {
  if (!token) return false;
  if (token === serviceKey) return true;
  if (!token.startsWith('sb_secret_') && !token.startsWith('eyJ')) return false;
  const res = await fetch(`${url}/auth/v1/admin/users?per_page=1`, { headers: { apikey: token, Authorization: `Bearer ${token}` } }).catch(() => null);
  return !!res && res.ok;
}
