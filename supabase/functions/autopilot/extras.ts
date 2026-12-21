// Booker mode and Watch-along: the autopilot's database side. Decisions are made by the pure,
// tested code in ../_shared/auto/booker.ts and ../_shared/auto/watchAlong.ts.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { once, push, settle } from '../_shared/io.ts';
import { slug } from '../_shared/game/templates.ts';
import { BOOKER_LEAD_DAYS, BOOKER_MIN_DAYS, BOOKER_PREFIX, BOOKER_SOURCE, bookerAnswer, bookerFill, bookerQuestions, bookerTopUp, type RecentMatch, type StoryRow } from '../_shared/auto/booker.ts';
import { groupCallMessage, groupCalls } from '../_shared/auto/watchAlong.ts';

const DAY = 24 * 3600_000;

export const isBookerShow = (s: { auto_key?: string | null }) => !!s.auto_key && s.auto_key.startsWith(BOOKER_PREFIX);

// Two plain reads, no embedded join: matches link to shows twice (show_id and mirror_show_id), so
// an embed is ambiguous and the database refuses it.
async function recentMatches(db: SupabaseClient, now: number): Promise<RecentMatch[]> {
  const { data: shows, error } = await db.from('shows').select('id, starts_at').in('kind', ['raw', 'smackdown', 'ple']).eq('cancelled', false)
    .gte('starts_at', new Date(now - 120 * DAY).toISOString()).lte('starts_at', new Date(now).toISOString());
  if (error) throw new Error(`Booker: could not read recent shows (${error.message})`);
  if (!shows?.length) return [];
  const when = new Map(shows.map((s) => [s.id, s.starts_at as string]));
  const { data: ms, error: me } = await db.from('matches').select('show_id, title_name, name, sides').in('show_id', [...when.keys()]);
  if (me) throw new Error(`Booker: could not read recent matches (${me.message})`);
  return (ms ?? []).map((m) => ({ title_name: m.title_name, name: m.name, sides: m.sides ?? [], starts_at: when.get(m.show_id) ?? '' }));
}

// Never build or fill a card from an empty roster: that is a read problem, not real news.
const MIN_RECENT = 5;

async function storyline(db: SupabaseClient): Promise<StoryRow[]> {
  const { data } = await db.from('storyline').select('kind, title, holder, since, active, updated_at');
  return (data ?? []) as StoryRow[];
}

async function rumblesOf(db: SupabaseClient, showId: string) {
  const { data } = await db.from('matches').select('key, name, sides').eq('show_id', showId).eq('stipulation', 'rumble').order('sort');
  return (data ?? []) as { key: string; name: string | null; sides: { label: string; names: string[] }[] }[];
}

/**
 * One Booker card per upcoming PLE (made up to 60 days ahead, locks when the PLE starts), kept in
 * step with it (start time, new champions, declared Rumble entrants), and settled once the PLE is.
 */
export async function bookerStep(db: SupabaseClient, log: string[], now: number) {
  // 1. make cards for PLEs coming up
  const { data: targets } = await db.from('shows').select('id, title, starts_at, ends_at').eq('kind', 'ple').eq('cancelled', false).neq('status', 'settled')
    .gte('starts_at', new Date(now + BOOKER_MIN_DAYS * DAY).toISOString()).lte('starts_at', new Date(now + BOOKER_LEAD_DAYS * DAY).toISOString());
  for (const t of targets ?? []) {
    const key = `${BOOKER_PREFIX}${t.id}`;
    const { data: have } = await db.from('shows').select('id').eq('auto_key', key).limit(1);
    if (have?.length) continue;
    const [story, recent, rumbles] = await Promise.all([storyline(db), recentMatches(db, now), rumblesOf(db, t.id)]);
    if (recent.length < MIN_RECENT) { log.push(`Booker card for ${t.title} waiting: only ${recent.length} recent match(es) found`); continue; }
    const qs = bookerQuestions({ target: { title: t.title }, story, recent, rumbles });
    if (qs.length < 2) continue;
    const { data: show, error } = await db.from('shows').insert({
      kind: 'futures', title: `Booker: ${t.title}`, starts_at: t.starts_at, ends_at: t.ends_at, opens_at: new Date(now).toISOString(),
      status: 'draft', auto_key: key, auto_managed: false, result_source_urls: [],
    }).select('id').single();
    if (error || !show) { log.push(`Booker card for ${t.title} failed: ${error?.message}`); continue; }
    let ok = true;
    for (const [i, q] of qs.entries()) {
      const { data: row, error: qe } = await db.from('questions').insert({ show_id: show.id, key: q.key, match_key: null, kind: q.kind, prompt: q.prompt, sort: i, lockable: true, admin_confirm_only: false, multi_correct: false, early_bonus: true, derived: null }).select('id').single();
      if (qe || !row) { ok = false; break; }
      const { error: oe } = await db.from('options').insert(q.options.map((o, j) => ({ question_id: row.id, key: o.key, label: o.label, points: o.points, lock_penalty: o.lockPenalty, is_catch_all: o.isCatchAll, sort: j })));
      if (oe) { ok = false; break; }
    }
    if (!ok) { await db.from('shows').delete().eq('id', show.id); log.push(`Booker card for ${t.title} failed while adding questions`); continue; }
    // published only once every question is in, so nobody sees half a card
    await db.from('shows').update({ status: 'published' }).eq('id', show.id);
    log.push(`Booker: ${t.title} card made (${qs.length} calls)`);
    if (await once(db, `booker-new:${t.id}`)) await push(db, { all: true }, `Booker: ${t.title}`, 'Call it weeks early. The earlier you pick, the bigger the bonus.', `/show/${show.id}`);
  }

  // 2. keep open cards in step, and 3. settle them once their PLE is settled
  const { data: cards } = await db.from('shows').select('*').like('auto_key', `${BOOKER_PREFIX}%`).eq('cancelled', false).eq('status', 'published');
  for (const s of cards ?? []) {
    const { data: t } = await db.from('shows').select('id, title, starts_at, ends_at, status, cancelled').eq('id', s.auto_key.slice(BOOKER_PREFIX.length)).maybeSingle();
    if (!t || t.cancelled) {
      await db.from('shows').update({ cancelled: true, cancel_reason: 'The event was cancelled' }).eq('id', s.id);
      log.push(`${s.title}: event cancelled, card hidden`);
      continue;
    }
    const { data: qs } = await db.from('questions').select('id, key, status, options(id, key, label, is_catch_all, sort, points)').eq('show_id', s.id);
    const locked = Date.parse(s.locks_at) <= now;
    if (!locked) {
      if (t.starts_at !== s.starts_at || t.ends_at !== s.ends_at) {
        await db.from('shows').update({ starts_at: t.starts_at, ends_at: t.ends_at }).eq('id', s.id);
        log.push(`${s.title}: follows the event's new start time`);
      }
      const [story, rumbles, recent] = await Promise.all([storyline(db), rumblesOf(db, t.id), recentMatches(db, now)]);
      if (recent.length >= MIN_RECENT) {
        const fresh = bookerQuestions({ target: { title: t.title }, story, recent, rumbles });
        // deno-lint-ignore no-explicit-any
        const have = (qs ?? []).map((q: any) => {
          const o = [...(q.options ?? [])].sort((a, b) => a.sort - b.sort);
          return { key: q.key, labels: o.map((x) => x.label), points: o.map((x) => x.points) };
        });
        const fill = bookerFill(fresh, have);
        // a new call that comes before every existing one on a fresh card (the Rumbles) goes first
        const firstOld = fresh.findIndex((q) => have.some((h) => h.key === q.key));
        let sort = (qs ?? []).length;
        for (const nq of fill.questions) {
          const at = fresh.indexOf(nq);
          const qSort = firstOld >= 0 && at < firstOld ? at - firstOld : sort++;
          const { data: row, error: qe } = await db.from('questions').insert({ show_id: s.id, key: nq.key, match_key: null, kind: nq.kind, prompt: nq.prompt, sort: qSort, lockable: true, admin_confirm_only: false, multi_correct: false, early_bonus: true, derived: null }).select('id, key, status, options(id, key, label, is_catch_all, sort)').single();
          if (qe || !row) { log.push(`${s.title}: could not add "${nq.prompt}" (${qe?.message})`); continue; }
          const { error: oe } = await db.from('options').insert(nq.options.map((o, j) => ({ question_id: row.id, key: o.key, label: o.label, points: o.points, lock_penalty: o.lockPenalty, is_catch_all: o.isCatchAll, sort: j })));
          if (oe) { await db.from('questions').delete().eq('id', row.id); log.push(`${s.title}: could not add "${nq.prompt}" (${oe.message})`); continue; }
          log.push(`${s.title}: new call "${nq.prompt}"`);
        }
        // re-price names (rarer = more points) only on calls nobody has picked yet, so no one's pick changes value
        if (fill.prices.length) {
          const { data: picked } = await db.from('picks').select('question_id').eq('show_id', s.id);
          const pickedIds = new Set((picked ?? []).map((p) => p.question_id));
          let n = 0;
          for (const pr of fill.prices) {
            // deno-lint-ignore no-explicit-any
            const q: any = (qs ?? []).find((x) => x.key === pr.key);
            // deno-lint-ignore no-explicit-any
            const o = q?.options?.find((x: any) => x.label === pr.label);
            if (!q || !o || pickedIds.has(q.id)) continue;
            const { error: pe } = await db.from('options').update({ points: pr.points }).eq('id', o.id);
            if (!pe) { o.points = pr.points; n++; }
          }
          if (n) log.push(`${s.title}: re-priced ${n} name(s)`);
        }
        for (const f of fill.names) {
          // deno-lint-ignore no-explicit-any
          const q: any = (qs ?? []).find((x) => x.key === f.key);
          if (!q) continue;
          // deno-lint-ignore no-explicit-any
          const opts = [...(q.options ?? [])].sort((a: any, b: any) => a.sort - b.sort);
          // deno-lint-ignore no-explicit-any
          const catchAll = opts.find((o: any) => o.is_catch_all);
          const base = catchAll ? catchAll.sort : opts.length;
          const { error: ie } = await db.from('options').insert(f.add.map((a, i) => ({ question_id: q.id, key: slug(a.label), label: a.label, points: a.points, lock_penalty: 0, is_catch_all: false, sort: base + i })));
          if (ie) { log.push(`${s.title}: could not add names (${ie.message})`); continue; }
          if (catchAll) await db.from('options').update({ sort: base + f.add.length }).eq('id', catchAll.id);
          q.options = [...opts.filter((o) => o !== catchAll), ...f.add.map((a, i) => ({ label: a.label, sort: base + i, is_catch_all: false })), ...(catchAll ? [{ ...catchAll, sort: base + f.add.length }] : [])];
          log.push(`${s.title}: added ${f.add.map((a) => a.label).join(', ')}`);
        }
      }
      for (const q of qs ?? []) {
        // deno-lint-ignore no-explicit-any
        const opts = [...((q as any).options ?? [])].sort((a, b) => a.sort - b.sort);
        const add = bookerTopUp(q.key, opts.map((o) => o.label), { story, rumbles });
        if (!add.length) continue;
        const catchAll = opts.find((o) => o.is_catch_all);
        const base = catchAll ? catchAll.sort : opts.length;
        await db.from('options').insert(add.map((a, i) => ({ question_id: q.id, key: slug(a.label), label: a.label, points: a.points, lock_penalty: 0, is_catch_all: false, sort: base + i })));
        if (catchAll) await db.from('options').update({ sort: base + add.length }).eq('id', catchAll.id);
        log.push(`${s.title}: added ${add.map((a) => a.label).join(', ')}`);
      }
      continue;
    }
    if (t.status !== 'settled') continue;
    const [story, { data: tq }, { data: reps }] = await Promise.all([
      storyline(db),
      db.from('questions').select('key, status, correct_option_ids, options(id, label)').eq('show_id', t.id),
      db.from('result_reports').select('question_id').eq('source', BOOKER_SOURCE).in('question_id', (qs ?? []).map((q) => q.id).concat(['00000000-0000-0000-0000-000000000000'])),
    ]);
    // deno-lint-ignore no-explicit-any
    const target = new Map((tq ?? []).map((q: any) => [q.key, { status: q.status, correctLabels: (q.options ?? []).filter((o: { id: string }) => (q.correct_option_ids ?? []).includes(o.id)).map((o: { label: string }) => o.label) }]));
    const reported = new Set((reps ?? []).map((r) => r.question_id));
    const rows: { question_id: string; source: string; answer: string | string[]; evidence: string }[] = [];
    for (const q of qs ?? []) {
      if (q.status !== 'open' || reported.has(q.id)) continue;
      // deno-lint-ignore no-explicit-any
      const opts = (q as any).options as { id: string; key: string; label: string; is_catch_all: boolean }[];
      const a = bookerAnswer(q.key, opts.map((o) => ({ key: o.key, label: o.label, isCatchAll: o.is_catch_all })), { story, target, targetEndsAt: t.ends_at, bookerOpenedAt: s.opens_at ?? s.created_at });
      if (!a) continue;
      rows.push({ question_id: q.id, source: BOOKER_SOURCE, answer: a.optionKeys === 'void' ? 'void' : opts.filter((o) => (a.optionKeys as string[]).includes(o.key)).map((o) => o.id), evidence: a.evidence.slice(0, 500) });
    }
    if (rows.length) await db.from('result_reports').insert(rows);
    const r = await settle(db, s.id, null, true, true);
    log.push(`${s.title}: ${r.published ? `results published (${r.players} players)` : r.blocked}`);
    if (!r.published && now - Date.parse(t.ends_at) > 6 * 3600_000 && (await once(db, `booker-stuck:${s.id}`))) {
      await push(db, { admins: true }, `${s.title}: some calls can't be worked out`, 'Nothing to do: anything still unclear 12 hours after the event is voided automatically. Tap to decide them now.', `/admin/show/${s.id}`);
    }
  }
}

/** Watch-along pushes: "3 of 5 called it" per group, once per match, as each winner is confirmed. */
export async function watchAlongPush(db: SupabaseClient, show: { id: string; title: string }) {
  const { data: live, error } = await db.rpc('live_results', { p_show: show.id });
  if (error || !live?.length) return;
  const confirmed = new Map((live as { question_id: string; option_ids: string[]; confirmed: boolean }[]).filter((r) => r.confirmed).map((r) => [r.question_id, r.option_ids]));
  if (!confirmed.size) return;
  const { data: qs } = await db.from('questions').select('id, match_key').eq('show_id', show.id).eq('kind', 'winner').in('id', [...confirmed.keys()]);
  for (const q of qs ?? []) {
    if (!(await once(db, `watch:${q.id}`))) continue;
    const { data: picks } = await db.from('picks').select('user_id, option_id').eq('question_id', q.id);
    const users = [...new Set((picks ?? []).map((p) => p.user_id))];
    if (users.length < 2) continue;
    const [{ data: mem }, { data: ok }, { data: m }] = await Promise.all([
      db.from('memberships').select('group_id, user_id').in('user_id', users).is('left_at', null),
      db.from('profiles').select('id').in('id', users).eq('spoiler_free', false),
      db.from('matches').select('name, sides').eq('show_id', show.id).eq('key', q.match_key).maybeSingle(),
    ]);
    const groupIds = [...new Set((mem ?? []).map((x) => x.group_id))];
    if (!groupIds.length || !ok?.length) continue;
    const { data: groups } = await db.from('groups').select('id, name').in('id', groupIds);
    const label = m?.name || (m?.sides ?? []).map((sd: { label: string }) => sd.label).join(' vs ') || 'the last match';
    const calls = groupCalls({ correctOptionIds: confirmed.get(q.id) ?? [], picks: picks ?? [], memberships: mem ?? [], groupNames: new Map((groups ?? []).map((g) => [g.id, g.name])), spoilerOk: new Set(ok.map((p) => p.id)) });
    for (const c of calls) {
      const msg = groupCallMessage(c, label);
      await push(db, { users: c.users }, msg.title, msg.body, `/show/${show.id}`);
    }
  }
}
