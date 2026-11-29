// Autopilot — runs every 15 minutes (see supabase/cron.sql). Every step is safe to repeat.
//
//  1. Plan:      create the next two weeks of Raw (Mon) / SmackDown (Fri) shows from the schedule
//  2. Announce:  read WWE.com's previews for each upcoming show → add clear matches to the card,
//                queue anything unclear for the admin; Rumble entrants join the Rumble
//  3. Publish:   a draft with at least one question goes live → "New card" push (once)
//  4. Protect:   a "spoilers/taping" article for a show that hasn't aired → lock picks now
//  5. Remind:    an hour before the lock, nudge players who haven't finished (once)
//  6. Results:   after the show, find that night's results articles, collect, settle when sources agree
//  7. Tidy:      weekly shows that never got a card are cancelled (hidden) once they start
//  8. Escalate:  tell admins (once) when something needs a person
//
// POST {}                    (service-role key: the scheduler)
// POST { dry_run: true }     (admin JWT: shows what it would do — no writes)
// POST { run: true }         (admin JWT: run now)
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { collect, fetchText, matchKeyFor, once, push, settle, syncCard } from '../_shared/io.ts';
import { parseAnnouncement, startTimeET } from '../_shared/auto/announcements.ts';
import { easternDate, findResultsArticle, findSpoilers, linksUnder, pageMeta, parseFeed, previewLinks, type FeedItem } from '../_shared/auto/discovery.ts';
import { slug } from '../_shared/game/templates.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const WWE = 'https://www.wwe.com';
const FEEDS = ['https://www.wrestlinginc.com/feed/', 'https://www.fightful.com/rss.xml'];
const HOUR = 3600_000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const body = await req.json().catch(() => ({}));
  if (token !== serviceKey) {
    const { data: u } = await db.auth.getUser(token);
    const { data: p } = u.user ? await db.from('profiles').select('is_admin').eq('id', u.user.id).single() : { data: null };
    if (!p?.is_admin) return json({ error: { code: 'forbidden', message: 'Admins only' } }, 403);
  }
  const log: string[] = [];
  try {
    await run(db, log, !!body.dry_run);
    return json({ ok: true, log });
  } catch (e) {
    log.push(`FAILED: ${String((e as Error).message ?? e)}`);
    await notifyAdminsOnce(db, `autopilot-failed:${new Date().toISOString().slice(0, 13)}`, 'Autopilot hit a problem', log.at(-1)!);
    return json({ ok: false, log }, 500);
  }
});

async function run(db: SupabaseClient, log: string[], dry: boolean) {
  const now = Date.now();

  // 1. Plan
  if (!dry) {
    const { data: made } = await db.rpc('plan_shows', { p_days: 14 });
    if (made) log.push(`planned ${made} new show(s)`);
  }

  const { data: shows } = await db.from('shows').select('*').eq('cancelled', false).neq('status', 'settled').gte('ends_at', new Date(now - 36 * HOUR).toISOString()).lte('starts_at', new Date(now + 8 * 24 * HOUR).toISOString()).order('starts_at');
  const pages = new Map<string, string | null>();
  const page = async (u: string) => {
    if (!pages.has(u)) pages.set(u, await fetchText(u).catch((e) => { log.push(`could not read ${u}: ${e.message}`); return null; }));
    return pages.get(u)!;
  };
  let feedItems: FeedItem[] | null = null;
  const feeds = async () => {
    if (!feedItems) {
      feedItems = [];
      for (const f of FEEDS) {
        const xml = await fetchText(f).catch(() => null);
        if (xml) feedItems.push(...parseFeed(xml));
        else log.push(`feed unavailable: ${f}`);
      }
    }
    return feedItems;
  };

  for (const s of shows ?? []) {
    const locked = Date.parse(s.locks_at) <= now;
    const ended = Date.parse(s.ends_at) <= now;
    const usDate = easternDate(s.starts_at);
    const ref = { kind: s.kind, title: s.title, date: usDate, startsAt: s.starts_at };

    // 2. Announce (until the bell)
    if (!locked && s.source_page) {
      const added = await importAnnouncements(db, s, page, log, dry);
      if (added && !dry) {
        const r = await syncCard(db, s.id);
        if (r.changed) log.push(`${s.title}: card updated (${r.changed} change(s))`);
      }
    }

    // 3. Publish
    if (!locked && s.status === 'draft' && s.auto_managed && !dry) {
      const { count } = await db.from('questions').select('*', { count: 'exact', head: true }).eq('show_id', s.id);
      if ((count ?? 0) > 0 && Date.parse(s.starts_at) - now < 7 * 24 * HOUR) {
        await db.from('shows').update({ status: 'published' }).eq('id', s.id);
        log.push(`${s.title}: published`);
        if (await once(db, `new-card:${s.id}`)) await push(db, { all: true }, `New card: ${s.title}`, 'Make your picks before the bell.', `/show/${s.id}`);
      }
    }

    // 4. Protect against spoilers (taped shows)
    if (!locked && s.status === 'published' && Date.parse(s.starts_at) - now < 6 * 24 * HOUR) {
      const spoil = findSpoilers(await feeds(), ref);
      if (spoil) {
        log.push(`${s.title}: spoilers are out ("${spoil.title}") — locking picks`);
        if (!dry) {
          const at = spoil.published && Date.parse(spoil.published) < now ? spoil.published : new Date(now).toISOString();
          await db.from('shows').update({ locked_early_at: at }).eq('id', s.id);
          await notifyAdminsOnce(db, `spoiler-lock:${s.id}`, `${s.title} locked early`, `Spoilers found: ${spoil.title}`);
        }
      }
    }

    // 5. Remind (45–75 min before the lock)
    const toLock = Date.parse(s.locks_at) - now;
    if (!dry && s.status === 'published' && toLock > 45 * 60_000 && toLock <= 75 * 60_000 && (await once(db, `reminder:${s.id}`))) {
      const unfinished = await playersWithPicksLeft(db, s.id);
      await push(db, { users: unfinished }, `${s.title} locks in an hour`, 'You’ve still got picks to make.', `/show/${s.id}`);
      log.push(`${s.title}: reminded ${unfinished.length} player(s)`);
    }

    // 6. Results
    if (ended && s.status === 'published') {
      const found = [findResultsArticle(await feeds(), ref)?.link].filter(Boolean) as string[];
      const urls = [...new Set([...(s.result_source_urls ?? []), ...found])];
      if (urls.length !== (s.result_source_urls ?? []).length) {
        log.push(`${s.title}: results sources ${urls.join(', ')}`);
        if (!dry) await db.from('shows').update({ result_source_urls: urls }).eq('id', s.id);
      }
      if (!dry) {
        await collect(db, s.id);
        const r = await settle(db, s.id, null, false, true);
        log.push(`${s.title}: ${r.published ? `results published (${r.players} players)` : r.blocked}`);
        const waiting = r.outcomes.filter((o: { state: string }) => o.state === 'manual' || o.state === 'waiting').length;
        if (!r.published && waiting && now - Date.parse(s.ends_at) > 3 * HOUR) {
          await notifyAdminsOnce(db, `needs-you:${s.id}`, `${s.title} needs you`, `${waiting} question(s) couldn’t be confirmed automatically.`, `/admin/show/${s.id}`);
        }
      }
    }

    // 7. Tidy: a weekly show that never got a card
    if (locked && s.auto_managed && s.status === 'draft' && !dry) {
      await db.from('shows').update({ cancelled: true, cancel_reason: 'No matches were announced' }).eq('id', s.id);
      log.push(`${s.title}: no card was announced — hidden`);
    }

    // 8. Escalate unclear announcements close to the show
    if (!locked && !dry && Date.parse(s.starts_at) - now < 24 * HOUR) {
      const { count } = await db.from('match_suggestions').select('*', { count: 'exact', head: true }).eq('show_id', s.id).eq('status', 'pending');
      if (count) await notifyAdminsOnce(db, `suggestions:${s.id}`, `${s.title}: ${count} announcement(s) to check`, 'Tap to add or ignore them.', `/admin/show/${s.id}`);
    }
  }
}

/** Read WWE.com previews for one show. Returns true if the card's matches changed. */
async function importAnnouncements(db: SupabaseClient, s: any, page: (u: string) => Promise<string | null>, log: string[], dry: boolean): Promise<boolean> {
  const weekly = s.kind === 'raw' || s.kind === 'smackdown';
  const date = s.source_page.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const index = await page(WWE + (weekly ? `/shows/${s.kind}` : s.source_page));
  if (!index) return false;
  const links = weekly ? previewLinks(index, s.kind).filter((l) => l.date === date) : linksUnder(index, s.source_page);
  if (!links.length) return false;

  const { data: seen } = await db.from('match_suggestions').select('source_url').eq('show_id', s.id);
  const { data: matches } = await db.from('matches').select('*').eq('show_id', s.id);
  const known = new Set((seen ?? []).map((x) => x.source_url));
  const keys = (matches ?? []).map((m) => m.key);
  const namesOnCard = new Set((matches ?? []).flatMap((m) => m.sides.flatMap((sd: any) => [sd.label, ...sd.names])).map((n: string) => slug(n)));
  let changed = false;

  for (const l of links) {
    const src = WWE + l.path;
    if (known.has(src)) continue;
    const html = await page(src);
    const meta = html ? pageMeta(html) : { title: l.text, description: '' };
    const headline = meta.title || l.text;
    const a = parseAnnouncement(headline, meta.description);

    // the start time WWE gives ("tonight at 8 ET") — weekly shows only, small changes only
    const t = startTimeET(meta.description);
    if (t && weekly && !dry) await maybeMoveStart(db, s, t, log);

    let status = 'pending';
    let reason: string | null = null;
    if (a.type === 'segment') status = 'ignored';
    else if (a.type === 'unknown') reason = a.reason;
    else if (a.type === 'match') {
      const overlap = a.sides.some((sd) => [sd.label, ...sd.names].some((n) => namesOnCard.has(slug(n))));
      if (overlap) reason = 'Someone in this match is already on the card — WWE may have changed a match';
      else if (a.confident) {
        status = 'auto_added';
        if (!dry) {
          const key = matchKeyFor(a.sides, keys);
          keys.push(key);
          await db.from('matches').insert({ show_id: s.id, key, sort: keys.length, stipulation: a.stipulation, sides: a.sides, title_name: a.titleName, is_title_match: !!a.titleName, champion_side: a.championSide, source_url: src, auto: true });
          a.sides.forEach((sd) => [sd.label, ...sd.names].forEach((n) => namesOnCard.add(slug(n))));
        }
        changed = true;
        log.push(`${s.title}: added "${headline}"`);
      }
    } else if (a.type === 'entrants') {
      const rumble = (matches ?? []).find((m) => m.stipulation === 'rumble' && (!a.rumble || new RegExp(`\\b${a.rumble}'?s\\b`, 'i').test(m.name ?? '')));
      if (rumble) {
        const have = new Set(rumble.sides.map((sd: any) => slug(sd.label)));
        const add = a.names.filter((n) => !have.has(slug(n)));
        if (add.length && !dry) await db.from('matches').update({ sides: [...rumble.sides, ...add.map((n) => ({ label: n, names: [n] }))] }).eq('id', rumble.id);
        status = 'auto_added';
        changed = changed || add.length > 0;
        log.push(`${s.title}: Rumble entrants +${add.join(', ')}`);
      } else reason = 'No Royal Rumble match on this card yet';
    }
    if (!dry) await db.from('match_suggestions').insert({ show_id: s.id, source_url: src, headline, description: meta.description, kind: a.type, parsed: a, reason, status });
    if (status === 'pending') log.push(`${s.title}: needs a look — "${headline}" (${reason})`);
  }
  return changed;
}

/** WWE says the show starts at a different time (e.g. a 7 ET special): move it, if the change is small. */
async function maybeMoveStart(db: SupabaseClient, s: any, t: { hour: number; minute: number }, log: string[]) {
  const date = easternDate(s.starts_at);
  // the instant that is t o'clock in New York on that date
  const guess = Date.parse(`${date}T${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}:00Z`);
  const offset = Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'UTC' })) - Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const start = guess + offset;
  const diff = start - Date.parse(s.starts_at);
  if (diff === 0 || Math.abs(diff) > 3 * HOUR || start <= Date.now()) return;
  const length = Date.parse(s.ends_at) - Date.parse(s.starts_at);
  await db.from('shows').update({ starts_at: new Date(start).toISOString(), ends_at: new Date(start + length).toISOString() }).eq('id', s.id);
  s.starts_at = new Date(start).toISOString();
  log.push(`${s.title}: start time moved to ${t.hour}:${String(t.minute).padStart(2, '0')} ET (from WWE.com)`);
}

async function playersWithPicksLeft(db: SupabaseClient, showId: string): Promise<string[]> {
  const { data: qs } = await db.from('questions').select('id').eq('show_id', showId).eq('status', 'open');
  const { data: picks } = await db.from('picks').select('user_id').eq('show_id', showId);
  const { data: players } = await db.from('profiles').select('id').not('push_token', 'is', null);
  const count = new Map<string, number>();
  for (const p of picks ?? []) count.set(p.user_id, (count.get(p.user_id) ?? 0) + 1);
  return (players ?? []).map((p) => p.id).filter((id) => (count.get(id) ?? 0) < (qs ?? []).length);
}

async function notifyAdminsOnce(db: SupabaseClient, key: string, title: string, body: string, link = '/admin') {
  if (await once(db, key)) await push(db, { admins: true }, title, body, link);
}
