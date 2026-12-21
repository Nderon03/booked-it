// Autopilot — runs every 15 minutes (see supabase/cron.sql). Every step is safe to repeat.
//
//  1. Plan:      create the next two weeks of Raw (Mon) / SmackDown (Fri) shows from the schedule
//  2. Announce:  read WWE.com's previews for each upcoming show → add clear matches to the card,
//                queue anything unclear for the admin; Rumble entrants join the Rumble
//  3. Publish:   a draft with questions goes live → "New card" push (once). Raw/SmackDown wait for
//                2+ matches, or go live 3h before the bell with at least 1 (see publish.ts)
//  4. Protect:   a "spoilers/taping" article for a show that hasn't aired → lock picks now
//  5. Remind:    an hour before the lock, nudge players who haven't finished (once)
//  6. Results:   after the show, find that night's results articles, collect, settle when sources agree
//  7. Tidy:      weekly shows that never got a card are cancelled (hidden) once they start
//  8. Escalate:  tell admins (once) when something needs a person
//  0. PLEs:      every 6 hours, look for upcoming PLEs on WWE.com and create them (start time
//                confirmed from WWE's previews, or by the admin with one tap)
// 10. Booker:    a long-range card for each PLE up to 60 days out; settles itself after the PLE
//  Watch-along:  as each match winner is confirmed, groups hear how many of them called it
//  2b. Re-check: a match whose preview disappears (45-min grace) is removed; a changed headline
//                is re-read; pickers of a changed match are told
//
// POST {}                    (service-role key: the scheduler)
// POST { dry_run: true }     (admin JWT: shows what it would do — no writes)
// POST { run: true }         (admin JWT: run now)
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { correctedAnswer, type ResultReport } from '../_shared/game/consensus.ts';
import { collect, fetchText, matchKeyFor, once, push, settle, syncCard, isServerKey } from '../_shared/io.ts';
import { kickoffLock, parseAnnouncement, startTimeET } from '../_shared/auto/announcements.ts';
import { extractLineup, FIGHTFUL_INDEX, findLineupPreview, parseLineupLine } from '../_shared/auto/lineup.ts';
import { currentHolders, holderChanges, MITB_LIST_URL } from '../_shared/auto/mitbHolders.ts';
import { announcedOrder } from '../_shared/auto/order.ts';
import { readyToPublish } from '../_shared/auto/publish.ts';
import { bookerStep, isBookerShow, watchAlongPush } from './extras.ts';
import { BLEACHER_INDEX, bleacherCandidates, easternDate, findResultsArticles, findSpoilers, publishedAt, sameNight, linksUnder, inPageDetails, pageMeta, parseFeed, parseWatchSchedule, previewLinks, type FeedItem, type WatchEntry } from '../_shared/auto/discovery.ts';
import { slug } from '../_shared/game/templates.ts';
import { decideStart, isRumbleSeries, listingFor, matchChanged, pleSeries, pleTitle, recheckMatch, replacementFor, upcomingFromSeriesPage, weeklySlot, type CardMatch } from '../_shared/auto/ple.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const WWE = 'https://www.wwe.com';
// results sources (one article per site; two independent sites must agree before anything scores)
const FEEDS = [
  'https://www.wrestlinginc.com/feed/',
  'https://www.fightful.com/rss.xml',
  'https://www.pwmania.com/feed',
  'https://www.ringsidenews.com/feed/',
  'https://www.wrestleview.com/feed/',
];
const HOUR = 3600_000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const body = await req.json().catch(() => ({}));
  if (!(await isServerKey(token, url, serviceKey))) {
    const { data: u } = await db.auth.getUser(token);
    const { data: p } = u.user ? await db.from('profiles').select('is_admin').eq('id', u.user.id).single() : { data: null };
    if (!p?.is_admin) return json({ error: { code: 'forbidden', message: 'Admins only' } }, 403);
  }
  const log: string[] = [];
  const dry = !!body.dry_run;
  try {
    if (body.live_only) await liveOnly(db, log);
    else await run(db, log, dry);
    if (!dry && (!body.live_only || log.length)) await recordRun(db, true, log, body.trigger === 'schedule' ? 'schedule' : 'manual');
    return json({ ok: true, log });
  } catch (e) {
    log.push(`FAILED: ${String((e as Error).message ?? e)}`);
    await notifyAdminsOnce(db, `autopilot-failed:${new Date().toISOString().slice(0, 13)}`, 'Autopilot hit a problem', log.at(-1)!);
    if (!dry) await recordRun(db, false, log, body.trigger === 'schedule' ? 'schedule' : 'manual');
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

  // WWE.com's "where to watch" listing — the official start times (it's on every page)
  const listingHtml = await fetchText(`${WWE}/shows/raw`).catch(() => null);
  const listing: WatchEntry[] = listingHtml ? parseWatchSchedule(listingHtml) : [];
  if (!listing.length) log.push('WWE.com schedule listing not found this run — times unchanged');

  // 0. PLEs (every 6 hours)
  const slot = `ple-scan:${new Date(now).toISOString().slice(0, 10)}-${Math.floor(new Date(now).getUTCHours() / 6)}`;
  if (dry || (await once(db, slot))) await scanPles(db, log, dry, now, listing);

  // 0a. Money in the Bank briefcase holders (every 6 hours) → cash-in questions on open cards
  const mitbSlot = `mitb-scan:${new Date(now).toISOString().slice(0, 10)}-${Math.floor(new Date(now).getUTCHours() / 6)}`;
  const storyChanged = !dry && (await once(db, mitbSlot)) ? await syncMitbHolders(db, log) : false;

  // 0b. Weekly slots follow WWE (e.g. Raw moving to 7 ET or to another night)
  if (listing.length && !dry) await followWeeklySlots(db, listing, log, now);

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

  /** Bleacher Report's article for this show, if its publish date matches the night. */
  const bleacher = async (s: { kind: string; starts_at: string; result_source_urls?: string[] | null }): Promise<string[]> => {
    if ((s.result_source_urls ?? []).some((u) => u.includes('bleacherreport.com'))) return [];
    const index = await page(BLEACHER_INDEX);
    if (!index) return [];
    for (const url of bleacherCandidates(index, s.kind)) {
      const html = await page(url);
      if (html && sameNight(publishedAt(html), s.starts_at)) return [url];
    }
    return [];
  };

  for (const s of shows ?? []) {
    if (isBookerShow(s)) continue; // Booker cards have their own step (10)
    const locked = Date.parse(s.locks_at) <= now;
    const ended = Date.parse(s.ends_at) <= now;
    const usDate = easternDate(s.starts_at);
    const ref = { kind: s.kind, title: s.title, date: usDate, startsAt: s.starts_at };

    // 1b. Start time from WWE's listing (+ event page for PLEs), until the bell
    if (!locked && s.kind === 'ple' && !dry) await syncPleStart(db, s, listing, log, now);
    if (!locked && (s.kind === 'raw' || s.kind === 'smackdown') && !dry) {
      // a one-off listing for this exact night ("SmackDown Friday Dec. 4 at 7 ET") beats the weekly slot
      const special = listingFor(s.kind === 'raw' ? 'Raw' : 'SmackDown', easternDate(s.starts_at), listing, 0);
      if (special) await maybeMoveStart(db, s, { hour: special.entry.hour, minute: special.entry.minute }, log);
    }

    // 2. Announce (until the bell)
    if (!locked && s.source_page) {
      const added = (await importAnnouncements(db, s, page, log, dry)) || storyChanged;
      if (added && !dry) {
        const r = await syncCard(db, s.id);
        if (r.changed) log.push(`${s.title}: card updated (${r.changed} change(s))`);
        // a match announced after people picked: tell them there's something new to call
        if (r.inserted && s.status === 'published') {
          const { count } = await db.from('questions').select('*', { count: 'exact', head: true }).eq('show_id', s.id);
          const { data: picks } = await db.from('picks').select('user_id').eq('show_id', s.id);
          const users = [...new Set((picks ?? []).map((p) => p.user_id))];
          if (users.length && (await once(db, `new-questions:${s.id}:${count}`))) await push(db, { users }, `New match added to ${s.title}`, 'WWE just announced another match. Make your call before the bell.', `/show/${s.id}`);
        }
      }
    }

    // 2c. Kickoff / pre-show matches happen before the bell → the whole card closes when the Kickoff starts
    if (!locked && !dry) {
      const { data: ko } = await db.from('matches').select('id').eq('show_id', s.id).eq('is_kickoff', true).limit(1);
      const want = ko?.length ? kickoffLock(s.starts_at) : null;
      const have = s.locked_early_at && Date.parse(s.locked_early_at) > now ? s.locked_early_at : null;
      if (want && (!have || Math.abs(Date.parse(have) - Date.parse(want)) > 60_000)) {
        await db.from('shows').update({ locked_early_at: want }).eq('id', s.id);
        log.push(`${s.title}: has a Kickoff match — picks close when the Kickoff starts`);
      } else if (!want && have) {
        await db.from('shows').update({ locked_early_at: null }).eq('id', s.id); // the Kickoff match was dropped
      }
    }

    // 3. Publish (a PLE waits for its start time to be confirmed — unless it's under 3 days away,
    //    when it goes live anyway: an early placeholder lock is always the safe side)
    if (!locked && s.status === 'draft' && s.auto_managed && !dry) {
      const { count } = await db.from('questions').select('*', { count: 'exact', head: true }).eq('show_id', s.id);
      // never waits for a person: without an official time the safe early placeholder applies,
      // and the admin only hears about it if WWE still hasn't listed a time 3 days out
      const timeOk = true;
      if (s.time_confirmed === false && Date.parse(s.starts_at) - now < 72 * HOUR) await notifyAdminsOnce(db, `no-time:${s.id}`, `${s.title}: WWE hasn’t listed a start time`, 'Picks close at a safe early placeholder until it does. You can set it by hand if you know it.', `/admin/show/${s.id}`);
      const { count: matchCount } = await db.from('matches').select('*', { count: 'exact', head: true }).eq('show_id', s.id);
      if (timeOk && readyToPublish({ kind: s.kind, questions: count ?? 0, matches: matchCount ?? 0, startsAt: s.starts_at, now })) {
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
      // one message per "picks left" count, so everyone reads their own number
      const byLeft = new Map<number, string[]>();
      for (const u of unfinished) byLeft.set(u.left, [...(byLeft.get(u.left) ?? []), u.id]);
      for (const [left, users] of byLeft) {
        const body = left === 1 ? 'One pick left. Finish your card before the bell.' : `${left} picks left. Finish your card before the bell.`;
        await push(db, { users }, `${s.title} locks in an hour`, body, `/show/${s.id}`);
      }
      log.push(`${s.title}: reminded ${unfinished.length} player(s)`);
    }

    // 6. Results — read while the show is on (live results for players), score only once it's over
    const live = Date.parse(s.starts_at) + 20 * 60_000 <= now;
    if (live && !ended && s.status === 'published' && !dry) {
      const found = [...findResultsArticles(await feeds(), ref).map((a) => a.link), ...(await bleacher(s))];
      const urls = [...new Set([...(s.result_source_urls ?? []), ...found])];
      if (urls.length !== (s.result_source_urls ?? []).length) await db.from('shows').update({ result_source_urls: urls }).eq('id', s.id);
      await collect(db, s.id);
      await watchAlongPush(db, s);
      // every match has its winner and the show is over: results go out now, not at the scheduled end
      const r = await settle(db, s.id, null, false, true);
      log.push(`${s.title}: live results checked${r.published ? `, results published (${r.players} players)` : ''}`);
    }
    if (ended && s.status === 'published') {
      const found = [...findResultsArticles(await feeds(), ref).map((a) => a.link), ...(await bleacher(s))];
      const urls = [...new Set([...(s.result_source_urls ?? []), ...found])];
      if (urls.length !== (s.result_source_urls ?? []).length) {
        log.push(`${s.title}: results sources ${urls.join(', ')}`);
        if (!dry) await db.from('shows').update({ result_source_urls: urls }).eq('id', s.id);
      }
      if (!dry) {
        await collect(db, s.id);
        await watchAlongPush(db, s);
        const r = await settle(db, s.id, null, false, true);
        log.push(`${s.title}: ${r.published ? `results published (${r.players} players)` : r.blocked}`);
        // sources that disagree: tell the admin straight away, one alert per question
        const split = r.outcomes.filter((o: { state: string; reason?: string }) => o.state === 'manual' && o.reason === 'Sources disagree');
        if (split.length) {
          const { data: qs } = await db.from('questions').select('id, prompt').in('id', split.map((o: { id: string }) => o.id));
          for (const qq of qs ?? []) await notifyAdminsOnce(db, `disagree:${s.id}:${qq.id}`, `${s.title}: sites split on one answer`, `${qq.prompt}. Nothing to do: if the sites still don't agree 12 hours after the show it's voided automatically (no points either way). Tap only if you want to decide it.`, `/admin/show/${s.id}`);
        }
        const stuck = r.outcomes.filter((o: { state: string }) => o.state === 'manual' || o.state === 'waiting') as { id: string }[];
        const waiting = stuck.length;
        if (!r.published && waiting && now - Date.parse(s.ends_at) > 3 * HOUR) {
          // name what's stuck, so the alert says where to look
          const { data: sq } = await db.from('questions').select('prompt').in('id', stuck.slice(0, 3).map((o) => o.id));
          const which = (sq ?? []).map((x) => x.prompt).join('; ');
          await notifyAdminsOnce(db, `needs-you:${s.id}`, `${s.title}: ${waiting} result(s) still open 3 hours on`, `${which}${waiting > 3 ? ` and ${waiting - 3} more` : ''}. Nothing to do: anything still unclear 12 hours after the show is voided automatically and the results go out. Tap to decide them now.`, `/admin/show/${s.id}`);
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

  // 9. Correction watch: for 2 days after results go out, re-read the sources once an hour.
  //    If the sites' majority now gives a different answer, scores are corrected automatically
  //    (players get a "Scores corrected" push). One site disagreeing on its own changes nothing.
  if (!dry) await watchCorrections(db, log, now);

  // 10. Booker mode: a long-range card for each PLE coming up (see extras.ts)
  if (!dry) await bookerStep(db, log, now);
}

/**
 * The quick pass (every 3 minutes): only shows that are on or just finished, only results.
 * Reads the results pages it already knows plus the news feeds, and publishes once everything's in.
 */
async function liveOnly(db: SupabaseClient, log: string[]) {
  const now = Date.now();
  const { data: shows } = await db.from('shows').select('*').eq('cancelled', false).eq('status', 'published').lte('starts_at', new Date(now - 10 * 60_000).toISOString()).gte('ends_at', new Date(now - 13 * HOUR).toISOString());
  if (!shows?.length) return;
  let items: FeedItem[] | null = null;
  for (const s of shows) {
    if (isBookerShow(s)) continue;
    if (!items) {
      items = [];
      for (const f of FEEDS) { const xml = await fetchText(f).catch(() => null); if (xml) items.push(...parseFeed(xml)); }
    }
    const ref = { kind: s.kind, title: s.title, date: easternDate(s.starts_at), startsAt: s.starts_at };
    const found = findResultsArticles(items, ref).map((a) => a.link);
    const urls = [...new Set([...(s.result_source_urls ?? []), ...found])];
    if (urls.length !== (s.result_source_urls ?? []).length) await db.from('shows').update({ result_source_urls: urls }).eq('id', s.id);
    await collect(db, s.id);
    await watchAlongPush(db, s);
    const r = await settle(db, s.id, null, false, true);
    if (r.published) log.push(`${s.title}: results published (${r.players} players)`);
  }
}

async function watchCorrections(db: SupabaseClient, log: string[], now: number) {
  const { data: done } = await db.from('shows').select('id, title, result_source_urls, ends_at').eq('status', 'settled').eq('cancelled', false).gte('ends_at', new Date(now - 48 * HOUR).toISOString());
  for (const s of done ?? []) {
    if (!(s.result_source_urls ?? []).length) continue;
    if (!(await once(db, `correction-watch:${s.id}:${new Date(now).toISOString().slice(0, 13)}`))) continue;
    await collect(db, s.id);
    const { data: qs } = await db.from('questions').select('id, prompt, status, correct_option_ids, multi_correct').eq('show_id', s.id);
    const ids = (qs ?? []).map((q) => q.id);
    if (!ids.length) continue;
    const [{ data: reps }, { data: opts }] = await Promise.all([
      db.from('result_reports').select('question_id, source, answer, is_admin, created_at').in('question_id', ids),
      db.from('options').select('id, question_id').in('question_id', ids),
    ]);
    const reports: ResultReport[] = (reps ?? []).map((r) => ({ questionId: r.question_id, source: r.source, answer: r.answer, isAdmin: r.is_admin, createdAt: r.created_at }));
    const moved = (qs ?? []).filter((q) => correctedAnswer({ id: q.id, optionIds: (opts ?? []).filter((o) => o.question_id === q.id).map((o) => o.id), adminConfirmOnly: false, multiCorrect: q.multi_correct, status: q.status, correctOptionIds: q.correct_option_ids ?? [] }, reports));
    if (!moved.length) continue;
    const r = await settle(db, s.id, null, false, true);
    log.push(`${s.title}: the sites corrected ${moved.map((q) => `"${q.prompt}"`).join(', ')}, ${r.published ? 'scores corrected automatically' : `not re-scored (${r.blocked})`}`);
  }
}

/** Read WWE.com previews for one show: add new matches, follow changes, drop pulled ones. Returns true if the card changed. */
async function importAnnouncements(db: SupabaseClient, s: any, page: (u: string) => Promise<string | null>, log: string[], dry: boolean): Promise<boolean> {
  const weekly = s.kind === 'raw' || s.kind === 'smackdown';
  const date = s.source_page.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const index = await page(WWE + (weekly ? `/shows/${s.kind}` : s.source_page));
  if (!index && !weekly) return false; // WWE.com unreachable: change nothing
  // newer event pages list the card on the page itself (jump links to "Full Details" cards)
  const details = !index || weekly ? [] : inPageDetails(index, s.source_page);
  const detailFor = (path: string) => details.find((d) => d.path === path);
  const links = !index ? [] : weekly ? previewLinks(index, s.kind).filter((l) => l.date === date) : [...linksUnder(index, s.source_page), ...details.map(({ path, text }) => ({ path, text }))];
  // "healthy" = the page clearly lists this show's previews; only then can a missing one mean "pulled"
  const pageHealthy = links.length > 0;

  const { data: seen } = await db.from('match_suggestions').select('source_url').eq('show_id', s.id);
  const { data: matchRows } = await db.from('matches').select('*').eq('show_id', s.id);
  const known = new Set((seen ?? []).map((x) => x.source_url));
  const keys = (matchRows ?? []).map((m) => m.key);
  const card: CardMatch[] = (matchRows ?? []).map((m) => ({ id: m.id, key: m.key, sourceUrl: m.source_url, headline: m.headline, missingSince: m.missing_since, sides: m.sides, stipulation: m.stipulation, titleName: m.title_name }));
  let changed = false;
  const affected: string[] = []; // match keys whose questions change (to tell pickers)

  const read = async (path: string, fallback: string) => {
    const d = detailFor(path);
    if (d) return { headline: d.text || fallback, description: d.description };
    const html = await page(WWE + path);
    const meta = html ? pageMeta(html) : { title: fallback, description: '' };
    return { headline: meta.title || fallback, description: meta.description };
  };

  // ── 1. Re-check what's already on the card ──
  for (const m of card) {
    const r = recheckMatch(m, links, pageHealthy, new Date());
    if (r.type === 'ok') continue;
    if (r.type === 'missing') {
      log.push(`${s.title}: preview for "${m.headline}" has gone — will remove it if it's still gone in 45 min`);
      if (!dry) await db.from('matches').update({ missing_since: r.since }).eq('id', m.id);
      m.missingSince = r.since;
    } else if (r.type === 'reappeared') {
      if (!dry) await db.from('matches').update({ missing_since: null }).eq('id', m.id);
      m.missingSince = null;
    } else if (r.type === 'remove') {
      log.push(`${s.title}: removed "${m.headline}" — WWE no longer lists it`);
      if (!dry) {
        affected.push(m.key);
        await db.from('matches').delete().eq('id', m.id);
        await db.from('match_suggestions').insert({ show_id: s.id, source_url: `${m.sourceUrl}#removed-${Date.now()}`, headline: m.headline ?? m.key, kind: 'match', reason: 'WWE stopped listing this match, so it was taken off the card', status: 'auto_added' });
        await notifyAdminsOnce(db, `removed:${m.id}`, `${s.title}: a match was taken off`, `${m.headline} — WWE no longer lists it.`, `/admin/show/${s.id}`);
      }
      changed = true;
    } else if (r.type === 'headline_changed') {
      const { headline, description } = await read(m.sourceUrl!.replace(WWE, ''), r.headline);
      const a = parseAnnouncement(headline, description);
      if (a.type === 'match' && a.confident) {
        if (matchChanged(m, a)) {
          log.push(`${s.title}: WWE changed "${m.headline}" → "${headline}"`);
          if (!dry) {
            affected.push(m.key);
            await db.from('matches').update({ sides: a.sides, stipulation: a.stipulation, title_name: a.titleName, is_title_match: !!a.titleName, champion_side: a.championSide, headline }).eq('id', m.id);
          }
          changed = true;
        } else if (!dry) await db.from('matches').update({ headline }).eq('id', m.id);
      } else if (!dry && (await once(db, `changed-unclear:${m.id}:${slug(headline)}`))) {
        await db.from('match_suggestions').insert({ show_id: s.id, source_url: `${m.sourceUrl}#changed-${Date.now()}`, headline, description, kind: a.type, parsed: a, reason: `WWE changed this preview (was “${m.headline}”) — check the match`, status: 'pending' });
      }
    }
  }

  // ── 2. New announcements ──
  // WWE.com previews first. If WWE.com has none for a weekly show (late, or its page is blocked),
  // fall back to the lineup in Fightful's preview article for that date.
  type Item = { src: string; load: () => Promise<{ headline: string; description: string }>; parse: (h: string, d: string) => ReturnType<typeof parseAnnouncement> };
  const items: Item[] = links.map((l) => ({ src: WWE + l.path, load: () => read(l.path, l.text), parse: parseAnnouncement }));
  if (weekly && !links.length && date) {
    const fIndex = await page(FIGHTFUL_INDEX);
    const preview = fIndex ? findLineupPreview(fIndex, s.kind, date) : null;
    const lineup = preview ? extractLineup((await page(preview)) ?? '') : [];
    if (lineup.length) log.push(`${s.title}: WWE.com has no previews yet — using the lineup from ${preview}`);
    for (const line of lineup) items.push({ src: `${preview}#${slug(line)}`, load: async () => ({ headline: line, description: '' }), parse: (h) => parseLineupLine(h) });
  }
  const namesOnCard = () => new Set(card.filter((m) => !m.missingSince).flatMap((m) => m.sides.flatMap((sd) => [sd.label, ...sd.names])).map((n) => slug(n)));
  for (const it of items) {
    const src = it.src;
    if (known.has(src) || card.some((m) => m.sourceUrl === src)) continue;
    const { headline, description } = await it.load();
    const a = it.parse(headline, description);

    const t = startTimeET(`${headline} | ${description}`);
    if (t && !dry) await maybeMoveStart(db, s, t, log, src.startsWith(WWE));

    let status = 'pending';
    let reason: string | null = null;
    if (a.type === 'segment') status = 'ignored';
    else if (a.type === 'unknown') reason = a.reason;
    else if (a.type === 'match') {
      const replaces = a.confident ? replacementFor(a, card) : null;
      const overlap = a.sides.some((sd) => [sd.label, ...sd.names].some((n) => namesOnCard().has(slug(n))));
      if (replaces) {
        status = 'auto_added';
        log.push(`${s.title}: "${headline}" replaces "${replaces.headline}"`);
        if (!dry) {
          affected.push(replaces.key);
          await db.from('matches').update({ sides: a.sides, stipulation: a.stipulation, title_name: a.titleName, is_title_match: !!a.titleName, champion_side: a.championSide, is_kickoff: !!a.kickoff, source_url: src, headline, missing_since: null }).eq('id', replaces.id);
        }
        Object.assign(replaces, { sides: a.sides, sourceUrl: src, headline, missingSince: null });
        changed = true;
      } else if (overlap) reason = 'Someone in this match is already on the card — WWE may have changed a match';
      else if (a.confident) {
        status = 'auto_added';
        const key = matchKeyFor(a.sides, keys);
        keys.push(key);
        if (!dry) await db.from('matches').insert({ show_id: s.id, key, sort: keys.length, stipulation: a.stipulation, sides: a.sides, title_name: a.titleName, is_title_match: !!a.titleName, champion_side: a.championSide, is_kickoff: !!a.kickoff, source_url: src, headline, auto: true });
        card.push({ id: key, key, sourceUrl: src, headline, missingSince: null, sides: a.sides, stipulation: a.stipulation, titleName: a.titleName });
        changed = true;
        log.push(`${s.title}: added "${headline}"`);
      }
    } else if (a.type === 'entrants') {
      const rumble = (matchRows ?? []).find((m) => m.stipulation === 'rumble' && (!a.rumble || new RegExp(`\\b${a.rumble}'?s\\b`, 'i').test(m.name ?? '')));
      if (rumble) {
        const have = new Set(rumble.sides.map((sd: any) => slug(sd.label)));
        const add = a.names.filter((n) => !have.has(slug(n)));
        if (add.length && !dry) {
          rumble.sides = [...rumble.sides, ...add.map((n) => ({ label: n, names: [n] }))];
          await db.from('matches').update({ sides: rumble.sides }).eq('id', rumble.id);
        }
        status = 'auto_added';
        changed = changed || add.length > 0;
        if (add.length) log.push(`${s.title}: Rumble entrants + ${add.join(', ')}`);
      } else reason = 'No Royal Rumble match on this card yet';
    }
    if (!dry) await db.from('match_suggestions').insert({ show_id: s.id, source_url: src, headline, description, kind: a.type, parsed: a, reason, status });
    if (status === 'pending') log.push(`${s.title}: needs a look — "${headline}" (${reason})`);
  }

  // ── 2b. Card order follows the source's order (until the results give the real running order) ──
  if (!dry && items.length) {
    const { data: now } = await db.from('matches').select('id, key, sort, source_url, name, sides').eq('show_id', s.id);
    const order = announcedOrder((now ?? []).map((m) => ({ key: m.key, sort: m.sort, sourceUrl: m.source_url, name: m.name, sides: m.sides })), items.map((i) => i.src));
    for (const m of now ?? []) {
      const want = order.get(m.key);
      if (want && want !== m.sort) await db.from('matches').update({ sort: want }).eq('id', m.id);
    }
  }

  // ── 3. Tell players whose picks were on a match that changed ──
  if (affected.length && !dry) {
    const { data: qs } = await db.from('questions').select('id').eq('show_id', s.id).in('match_key', affected);
    const { data: picks } = qs?.length ? await db.from('picks').select('user_id').in('question_id', qs.map((q) => q.id)) : { data: [] };
    const users = [...new Set((picks ?? []).map((p) => p.user_id))];
    if (users.length && (await once(db, `match-changed:${s.id}:${affected.sort().join(',')}`))) {
      await push(db, { users }, `A match on ${s.title} changed`, 'WWE updated the card. Check your picks.', `/show/${s.id}`);
    }
  }
  return changed;
}

/** Every 6 hours: upcoming PLEs on WWE.com → created as drafts (with Rumble matches for a Rumble). */
/** Briefcase holders from Wikipedia's Money in the Bank list. Returns true if anything changed. */
async function syncMitbHolders(db: SupabaseClient, log: string[]): Promise<boolean> {
  const html = await fetchText(MITB_LIST_URL).catch(() => null);
  const found = html ? currentHolders(html) : null;
  if (!found) { log.push('Money in the Bank holders: Wikipedia list unreadable this time — unchanged'); return false; }
  const { data: active } = await db.from('storyline').select('id, holder, title, auto').eq('kind', 'mitb').eq('active', true);
  const { add, retire } = holderChanges(found.holders, active ?? []);
  for (const h of add) {
    await db.from('storyline').insert({ kind: 'mitb', title: h.briefcase, holder: h.name, since: new Date().toISOString().slice(0, 10), active: true, auto: true });
    log.push(`Money in the Bank: ${h.name} holds the ${h.briefcase} briefcase — cash-in question added to open cards`);
  }
  if (retire.length) {
    await db.from('storyline').update({ active: false, updated_at: new Date().toISOString() }).in('id', retire);
    log.push(`Money in the Bank: ${retire.length} briefcase(s) no longer held`);
  }
  return add.length + retire.length > 0;
}

async function scanPles(db: SupabaseClient, log: string[], dry: boolean, now: number, listing: WatchEntry[]) {
  const index = await fetchText(`${WWE}/shows`).catch(() => null);
  if (!index) return log.push('PLE scan: WWE.com /shows unavailable');
  for (const series of pleSeries(index)) {
    const html = await fetchText(`${WWE}/shows/${series}`).catch(() => null);
    const found = html ? upcomingFromSeriesPage(html, series, new Date(now)) : null;
    if (!found) continue;
    const { data: exists } = await db.from('shows').select('id').or(`source_page.eq.${found.page},auto_key.eq.ple-${series}-${found.year}`).limit(1);
    if (exists?.length) continue;
    const pageHtml = await fetchText(WWE + found.page).catch(() => '');
    const title = pleTitle(pageHtml ? pageMeta(pageHtml).title : '', series, found.year);
    // start time from WWE's listing + the event page; if neither has it yet, a safe early
    // placeholder (7am Eastern) until they do
    const decision = decideStart(listingFor(title, found.date, listing), found.startsAt);
    const start = decision.type === 'unknown' ? easternWallClock(found.date, 7, 0) : decision.startsAt;
    log.push(`PLE found: ${title} on ${found.date} — ${decision.type === 'unknown' ? 'start time not listed yet (placeholder)' : `starts ${start} (${decision.sources.join(' + ')})`}`);
    if (dry) continue;
    const { data: show, error } = await db.from('shows').insert({
      kind: 'ple', title, starts_at: start, ends_at: new Date(Date.parse(start) + 5 * HOUR).toISOString(),
      auto_key: `ple-${series}-${found.year}`, auto_managed: true, source_page: found.page, ple_series: series,
      time_confirmed: decision.type !== 'unknown', status: 'draft', result_source_urls: [`${WWE}${found.page}/results`],
    }).select('id').single();
    if (error || !show) { log.push(`PLE create failed: ${error?.message}`); continue; }
    if (isRumbleSeries(series)) {
      await db.from('matches').insert([
        { show_id: show.id, key: 'mens-royal-rumble', sort: 0, stipulation: 'rumble', name: "Men's Royal Rumble", sides: [], auto: true },
        { show_id: show.id, key: 'womens-royal-rumble', sort: 1, stipulation: 'rumble', name: "Women's Royal Rumble", sides: [], auto: true },
      ]);
    }
    if (decision.type === 'conflict') await notifyAdminsOnce(db, `start-conflict:${show.id}`, `${title}: WWE lists two start times`, `${decision.detail}. Using the earlier one.`, `/admin/show/${show.id}`);
  }
}

/** The UTC instant for a wall-clock time in New York on a date. */
function easternWallClock(date: string, hour: number, minute: number): string {
  const guess = Date.parse(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`);
  const offset = Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'UTC' })) - Date.parse(new Date(guess).toLocaleString('en-US', { timeZone: 'America/New_York' }));
  return new Date(guess + offset).toISOString();
}

/** WWE says when the show starts ("tonight at 7 ET"): follow it. Weekly shows only move by up to 3h;
 *  an auto-found PLE (placeholder time) takes WWE's time and is marked confirmed. */
async function maybeMoveStart(db: SupabaseClient, s: any, t: { hour: number; minute: number; explicit?: boolean }, log: string[], fromWwe = false) {
  const start = Date.parse(easternWallClock(easternDate(s.starts_at), t.hour, t.minute));
  const diff = start - Date.parse(s.starts_at);
  const unconfirmed = s.time_confirmed === false;
  // a WWE.com page giving a clear "6 a.m. ET" may move a weekly show anywhere that day (tours abroad)
  const maxMove = fromWwe && t.explicit ? 24 * HOUR : 3 * HOUR;
  if (start <= Date.now() || (!unconfirmed && (diff === 0 || Math.abs(diff) > maxMove))) return;
  const length = Date.parse(s.ends_at) - Date.parse(s.starts_at);
  await db.from('shows').update({ starts_at: new Date(start).toISOString(), ends_at: new Date(start + length).toISOString(), time_confirmed: true }).eq('id', s.id);
  s.starts_at = new Date(start).toISOString();
  s.time_confirmed = true;
  log.push(`${s.title}: start time set to ${t.hour}:${String(t.minute).padStart(2, '0')} ET (from WWE.com)`);
}

/** A PLE's start follows WWE's own listing and event page (both checked every run until the bell). */
async function syncPleStart(db: SupabaseClient, s: any, listing: WatchEntry[], log: string[], now: number) {
  let seriesStart: string | null = null;
  if (s.ple_series) {
    const html = await fetchText(`${WWE}/shows/${s.ple_series}`).catch(() => null);
    const found = html ? upcomingFromSeriesPage(html, s.ple_series, new Date(now)) : null;
    if (found && found.date === easternDate(s.starts_at)) seriesStart = found.startsAt;
    else if (found && Math.abs(Date.parse(`${found.date}T12:00:00Z`) - Date.parse(s.starts_at)) <= 10 * 86400_000) seriesStart = found.startsAt;
  }
  const d = decideStart(listingFor(s.title, easternDate(s.starts_at), listing), seriesStart);
  if (d.type === 'unknown') return;
  const diff = Date.parse(d.startsAt) - Date.parse(s.starts_at);
  if (Math.abs(diff) < 60_000 && s.time_confirmed !== false) return;
  const length = Date.parse(s.ends_at) - Date.parse(s.starts_at);
  await db.from('shows').update({ starts_at: d.startsAt, ends_at: new Date(Date.parse(d.startsAt) + length).toISOString(), time_confirmed: true }).eq('id', s.id);
  log.push(`${s.title}: start time ${d.startsAt} (${d.sources.join(' + ')})${d.type === 'conflict' ? ' — sources disagree, using the earlier' : ''}`);
  if (d.type === 'conflict') await notifyAdminsOnce(db, `start-conflict:${s.id}:${d.startsAt}`, `${s.title}: WWE lists two start times`, `${d.detail}. Using the earlier one.`, `/admin/show/${s.id}`);
  if (s.status === 'published' && s.time_confirmed !== false && Math.abs(diff) >= 60_000) {
    const { data: picks } = await db.from('picks').select('user_id').eq('show_id', s.id);
    const users = [...new Set((picks ?? []).map((p) => p.user_id))];
    if (users.length && (await once(db, `time-moved:${s.id}:${d.startsAt}`))) await push(db, { users }, `${s.title} has a new start time`, 'Picks now close at the new bell time.', `/show/${s.id}`);
  }
  s.starts_at = d.startsAt;
  s.time_confirmed = true;
}

/** Raw / SmackDown slots follow WWE's listing ("Monday at 8 ET"); upcoming shows on the old slot move with it. */
async function followWeeklySlots(db: SupabaseClient, listing: WatchEntry[], log: string[], now: number) {
  const { data: rows } = await db.from('show_schedule').select('*').eq('active', true);
  for (const r of rows ?? []) {
    const slot = weeklySlot(r.kind, listing);
    if (!slot) continue;
    const time = `${String(slot.hour).padStart(2, '0')}:${String(slot.minute).padStart(2, '0')}`;
    if (slot.weekday === r.weekday && r.start_local.slice(0, 5) === time) continue;
    await db.from('show_schedule').update({ weekday: slot.weekday, start_local: time }).eq('id', r.id);
    log.push(`${r.kind}: WWE now lists it ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][slot.weekday!]} ${time} ET — schedule updated`);
    // upcoming auto shows still on the old slot: same night → new time; different night → hidden (the planner makes the new nights)
    const { data: shows } = await db.from('shows').select('*').eq('kind', r.kind).eq('auto_managed', true).eq('cancelled', false).gt('locks_at', new Date(now).toISOString());
    for (const s of shows ?? []) {
      const usDate = easternDate(s.starts_at);
      if (new Date(`${usDate}T12:00:00Z`).getUTCDay() === slot.weekday) {
        const start = easternWallClock(usDate, slot.hour, slot.minute);
        const length = Date.parse(s.ends_at) - Date.parse(s.starts_at);
        await db.from('shows').update({ starts_at: start, ends_at: new Date(Date.parse(start) + length).toISOString() }).eq('id', s.id);
      } else if (s.status === 'draft') {
        await db.from('shows').update({ cancelled: true, cancel_reason: 'WWE moved this show to another night' }).eq('id', s.id);
      }
    }
    await db.rpc('plan_shows', { p_days: 14 });
    await notifyAdminsOnce(db, `slot:${r.kind}:${slot.weekday}:${time}`, `${r.kind === 'raw' ? 'Raw' : 'SmackDown'} moved`, `WWE now lists it at ${time} ET — upcoming shows updated.`);
  }
}

/** Keep a short history of runs (admin health panel) and raise the alarm if WWE.com goes quiet for a day. */
async function recordRun(db: SupabaseClient, ok: boolean, log: string[], trigger: 'schedule' | 'manual') {
  const { error } = await db.from('autopilot_runs').insert({ ok, log, trigger });
  if (error) await db.from('autopilot_runs').insert({ ok, log }); // before the 'trigger' column exists
  const { data: old } = await db.from('autopilot_runs').select('id').order('ran_at', { ascending: false }).range(500, 600);
  if (old?.length) await db.from('autopilot_runs').delete().in('id', old.map((r) => r.id));
  const { data: recent } = await db.from('autopilot_runs').select('log, ran_at').gte('ran_at', new Date(Date.now() - 24 * HOUR).toISOString());
  const runs = recent ?? [];
  const silent = runs.length >= 60 && runs.every((r) => (r.log as string[]).some((l) => l.startsWith('WWE.com schedule listing not found')));
  if (silent) await notifyAdminsOnce(db, `silent-source:${new Date().toISOString().slice(0, 10)}`, 'WWE.com can’t be read', 'For 24 hours the app couldn’t read WWE.com’s schedule — WWE may have changed its site. Cards and times won’t update until it’s fixed.');
}

/** Everyone who can get a notification and hasn't finished this card, with how many picks they have left. */
async function playersWithPicksLeft(db: SupabaseClient, showId: string): Promise<{ id: string; left: number }[]> {
  const { data: qs } = await db.from('questions').select('id').eq('show_id', showId).eq('status', 'open');
  const { data: picks } = await db.from('picks').select('user_id').eq('show_id', showId);
  const { data: players } = await db.from('profiles').select('id').or('push_token.not.is.null,web_push.not.is.null');
  const total = (qs ?? []).length;
  const count = new Map<string, number>();
  for (const p of picks ?? []) count.set(p.user_id, (count.get(p.user_id) ?? 0) + 1);
  return (players ?? []).map((p) => ({ id: p.id, left: total - (count.get(p.id) ?? 0) })).filter((u) => total > 0 && u.left > 0);
}

async function notifyAdminsOnce(db: SupabaseClient, key: string, title: string, body: string, link = '/admin') {
  if (await once(db, key)) await push(db, { admins: true }, title, body, link);
}
