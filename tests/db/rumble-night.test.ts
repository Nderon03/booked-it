/**
 * End to end in real Postgres: build a Royal Rumble card from the templates, players pick through
 * submit_pick, picks lock, two results sources are parsed, the admin confirms the hand-checked
 * questions, the show settles and the scores land — then the futures card settles from it.
 */
import { Client } from 'pg';
import { randomUUID } from 'crypto';
import { showQuestions } from '@game/templates.ts';
import { specFromRows } from '@game/cardSpec.ts';
import { parseResults } from '@game/parser.ts';
import { settleShow } from '@game/settle.ts';
import { settleInputFromRows, settlementPayload } from '@game/fromRows.ts';
import type { KnownAnswer } from '@game/derive.ts';

const db = new Client({ connectionString: process.env.DATABASE_URL });
const sql = (text: string, params: unknown[] = []) => db.query(text, params);

async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await sql('begin');
  try {
    await sql('set local role authenticated');
    await sql(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    const out = await fn();
    await sql('commit');
    return out;
  } catch (e) {
    await sql('rollback');
    throw e;
  }
}

async function user(name: string) {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1, $2)', [id, `${name}@example.test`]);
  return id;
}

/** What the admin "Sync questions" button does, done directly. */
async function buildCard(showId: string, kind: 'ple' | 'futures') {
  const { rows: matches } = await sql('select * from matches where show_id = $1 order by sort', [showId]);
  const { rows: story } = await sql('select * from storyline where active');
  const defs = showQuestions(specFromRows(kind, matches, story));
  for (const [i, d] of defs.entries()) {
    const { rows: [q] } = await sql(
      `insert into questions (show_id, key, match_key, kind, prompt, sort, lockable, admin_confirm_only, multi_correct, early_bonus, derived)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [showId, d.key, d.matchKey ?? null, d.kind, d.prompt, i, d.lockable, d.adminConfirmOnly, !!d.multiCorrect, !!d.earlyBonus, d.derived ?? null],
    );
    for (const [j, o] of d.options.entries()) {
      await sql('insert into options (question_id, key, label, points, lock_penalty, is_catch_all, sort) values ($1,$2,$3,$4,$5,$6,$7)', [q.id, o.key, o.label, o.points, o.lockPenalty, !!o.isCatchAll, j]);
    }
  }
}

async function questionsOf(showId: string) {
  const { rows } = await sql('select * from questions where show_id = $1 order by sort', [showId]);
  const { rows: opts } = await sql('select o.* from options o join questions q on q.id = o.question_id where q.show_id = $1 order by o.sort', [showId]);
  return rows.map((q) => ({ ...q, options: opts.filter((o) => o.question_id === q.id) }));
}
const opt = (qs: Awaited<ReturnType<typeof questionsOf>>, key: string, optKey: string) => {
  const q = qs.find((x) => x.key === key)!;
  return { q: q.id as string, o: q.options.find((o: { key: string }) => o.key === optKey)!.id as string };
};

async function settle(showId: string, mirrored = new Map<string, KnownAnswer>()) {
  const { rows: [show] } = await sql('select * from shows where id = $1', [showId]);
  const questions = (await sql('select * from questions where show_id = $1', [showId])).rows;
  const options = (await sql('select o.* from options o join questions q on q.id = o.question_id where q.show_id = $1', [showId])).rows;
  const reports = (await sql('select r.* from result_reports r join questions q on q.id = r.question_id where q.show_id = $1', [showId])).rows;
  const picks = (await sql('select * from picks where show_id = $1', [showId])).rows;
  const memberships = (await sql('select * from memberships')).rows;
  const out = settleShow(settleInputFromRows({ show, questions, options, reports, picks, memberships, mirrored, now: new Date(), force: true }));
  if (out.complete) {
    const p = settlementPayload(out);
    await sql('select apply_settlement($1, $2, $3, null)', [showId, JSON.stringify(p.questions), JSON.stringify(p.scores)]);
  }
  return out;
}

beforeAll(() => db.connect());
afterAll(() => db.end());

test('a full Royal Rumble night', async () => {
  const [u1, u2, u3, u4, outsider, admin] = [await user('r1'), await user('r2'), await user('r3'), await user('r4'), await user('r5'), await user('radmin')];
  await sql('update profiles set is_admin = true where id = $1', [admin]);
  await sql('update storyline set active = false');
  await sql(`insert into storyline (kind, title, holder) values ('mitb', 'men''s briefcase', 'Case Holder')`);

  // the event + a futures card that opened a while ago
  const starts = new Date(Date.now() + 3600_000);
  const { rows: [ple] } = await sql(`insert into shows (kind, title, starts_at, ends_at) values ('ple', 'Royal Rumble 2027', $1, $1::timestamptz + interval '4 hours') returning id`, [starts]);
  const { rows: [fut] } = await sql(
    `insert into shows (kind, title, starts_at, ends_at, opens_at, status) values ('futures', 'Road to the Rumble', $1, $1, now() - interval '20 days', 'published') returning id`,
    [starts],
  );
  const entrants = ['Ace Hartley', 'Brick Malone', 'Jet Rowe', 'Kai Rowe'].map((n) => ({ label: n, names: [n] }));
  await sql(`insert into matches (show_id, key, sort, stipulation, name, sides) values ($1, 'mens-royal-rumble', 0, 'rumble', 'Men''s Royal Rumble', $2)`, [ple.id, JSON.stringify(entrants)]);
  await sql(
    `insert into matches (show_id, key, sort, stipulation, sides, is_title_match, title_name) values ($1, 'world', 1, 'standard', $2, true, 'World Title')`,
    [ple.id, JSON.stringify([{ label: 'Max Brand', names: ['Max Brand'] }, { label: 'Leo Brand', names: ['Leo Brand'] }])],
  );
  await sql(
    `insert into matches (show_id, key, sort, stipulation, name, sides, mirror_show_id, mirror_question_key) values ($1, 'mens', 0, 'standard', 'Who wins the men''s Royal Rumble?', $2, $3, 'mens-royal-rumble:winner')`,
    [fut.id, JSON.stringify([{ label: 'Ace Hartley', names: ['Ace Hartley'] }, { label: 'Jet Rowe', names: ['Jet Rowe'] }]), ple.id],
  );
  await buildCard(ple.id, 'ple');
  await buildCard(fut.id, 'futures');
  await sql(`update shows set status = 'published' where id = $1`, [ple.id]);
  const { rows: [rumbleWinnerQ] } = await sql(`select id from questions where show_id = $1 and key = 'mens-royal-rumble:winner'`, [ple.id]);
  await sql(`update questions set mirror_of = $1 where show_id = $2`, [rumbleWinnerQ.id, fut.id]);

  const qs = await questionsOf(ple.id);
  expect(qs.map((q) => q.key)).toEqual(expect.arrayContaining(['mens-royal-rumble:winner', 'mens-royal-rumble:iron_man', 'world:title_change', 'mitb:case-holder:cash_in']));

  // a group of four; the outsider plays only in the global league
  const { rows: [g] } = await as(u1, () => sql('select * from create_group($1)', ['Rumble Crew']));
  for (const u of [u2, u3, u4]) await as(u, () => sql('select join_group($1)', [g.invite_code]));
  // they've been in the group for a while (joining seconds before the lock would also work, but keep it realistic)
  await sql(`update memberships set joined_at = now() - interval '30 days' where group_id = $1`, [g.id]);

  const pick = (u: string, key: string, optKey: string, lock = false) => as(u, () => sql('select submit_pick($1, $2, $3)', [opt(qs, key, optKey).q, opt(qs, key, optKey).o, lock]));
  await pick(u1, 'mens-royal-rumble:winner', 'jet-rowe', true); // bold + locked
  await pick(u2, 'mens-royal-rumble:winner', 'ace-hartley');
  await pick(u3, 'mens-royal-rumble:winner', 'ace-hartley');
  await pick(u4, 'mens-royal-rumble:winner', 'ace-hartley');
  await pick(outsider, 'mens-royal-rumble:winner', 'jet-rowe');
  await pick(u2, 'mitb:case-holder:cash_in', 'no', true); // the "safe" Lock
  await pick(u3, 'world:winner', 'leo-brand');
  await pick(u4, 'world:title_change', 'yes');

  // futures picked weeks ago (before it opened? no — picks only work once open, which it is)
  const f = await questionsOf(fut.id);
  await as(u1, () => sql('select submit_pick($1, $2, false)', [f[0].id, f[0].options.find((o: { key: string }) => o.key === 'jet-rowe').id]));

  // (that futures pick was really made 19 days ago)
  await sql(`update picks set picked_at = now() - interval '19 days' where show_id = $1`, [fut.id]);

  // the bell: picks lock
  await sql(`update shows set locked_early_at = now() where id in ($1, $2)`, [ple.id, fut.id]);
  await expect(pick(u2, 'world:winner', 'max-brand')).rejects.toThrow(/picks_locked/);

  // two independent results articles
  const pq = qs.map((q) => ({ id: q.id, kind: q.kind, matchKey: q.match_key, options: q.options.map((o: { id: string; key: string; label: string; is_catch_all: boolean }) => ({ id: o.id, key: o.key, label: o.label, isCatchAll: o.is_catch_all })) }));
  const { rows: matchRows } = await sql('select * from matches where show_id = $1', [ple.id]);
  const pm = matchRows.map((m) => ({ key: m.key, sides: m.sides, name: m.name, stipulation: m.stipulation }));
  const articles: Record<string, string> = {
    'source:site-a': `Leo Brand def. Max Brand via pinfall to win the World Title.
      Jet Rowe won the Men's Royal Rumble, last eliminating Ace Hartley.
      Kai Rowe was the first eliminated. Ace Hartley lasted the longest.
      Jet Rowe had the most eliminations. Brick Malone entered at #1. Kai Rowe was entrant #30.`,
    'source:site-b': `World Title: Leo Brand defeated Max Brand by pinfall to become the new champion.
      Men's Royal Rumble: Jet Rowe wins the Men's Royal Rumble, eliminating Ace Hartley last.
      Kai Rowe was eliminated first. Ace Hartley lasted the longest of anyone.
      Most eliminations: Jet Rowe. Brick Malone was the #1 entrant. Kai Rowe entered at number 30.`,
  };
  for (const [source, text] of Object.entries(articles)) {
    for (const a of parseResults(text, pq, pm)) {
      await sql('insert into result_reports (question_id, source, answer, evidence) values ($1, $2, $3, $4)', [a.questionId, source, JSON.stringify(a.answer), a.evidence]);
    }
  }

  // before the admin confirms the hand-checked questions, nothing publishes
  let out = await settle(ple.id);
  expect(out.complete).toBe(false);
  const manual = out.outcomes.filter((o) => o.state !== 'settled' && o.state !== 'void').map((o) => o.key).sort();
  expect(manual).toEqual(['mens-royal-rumble:surprise_count', 'mens-royal-rumble:winner_entry_band', 'mitb:case-holder:cash_in', 'mitb:case-holder:cash_in_success'].sort());
  expect(await sql('select count(*)::int as n from scores where show_id = $1', [ple.id]).then((r) => r.rows[0].n)).toBe(0);

  // the admin confirms: he cashed in (and lost), winner entered at #21–30, 4 surprises
  const confirm = (key: string, optKey: string | 'void') =>
    as(admin, () => sql(`insert into result_reports (question_id, source, answer, is_admin) values ($1, 'admin', $2, true)`, [qs.find((q) => q.key === key)!.id, JSON.stringify(optKey === 'void' ? 'void' : [opt(qs, key, optKey).o])]));
  await confirm('mitb:case-holder:cash_in', 'yes');
  await confirm('mitb:case-holder:cash_in_success', 'no');
  await confirm('mens-royal-rumble:winner_entry_band', '21-30');
  await confirm('mens-royal-rumble:surprise_count', '3-5');

  out = await settle(ple.id);
  expect(out.complete).toBe(true);
  const ans = Object.fromEntries(out.outcomes.map((o) => [o.key, o]));
  expect(ans['show:title_changes_count']).toBeUndefined(); // only one title match → no count question
  expect(ans['world:title_change'].correctOptionIds).toEqual([opt(qs, 'world:title_change', 'yes').o]);
  expect(ans['mens-royal-rumble:entrant_1'].correctOptionIds).toEqual([opt(qs, 'mens-royal-rumble:entrant_1', 'brick-malone').o]);

  // scores: group members see their group's table, the outsider doesn't
  const groupScores = await as(u2, () => sql('select user_id, points from scores where show_id = $1 and group_id = $2', [ple.id, g.id]));
  const pts = Object.fromEntries(groupScores.rows.map((r) => [r.user_id, r.points]));
  // u1: only one of four called Jet Rowe → sole-caller ×3, Locked rare pick ×2.5 → capped at ×5 on 15 = 75
  expect(pts[u1]).toBe(75);
  // u2: wrong winner, and the "safe" cash-in Lock was wrong → −25
  expect(pts[u2]).toBe(-25);
  expect((await as(outsider, () => sql('select * from scores where group_id = $1', [g.id]))).rows).toHaveLength(0);
  expect((await as(outsider, () => sql('select * from scores where group_id is null and show_id = $1', [ple.id]))).rows.length).toBeGreaterThan(0);

  // the futures card settles from the Rumble result, with the early-call bonus
  const { rows: [srcQ] } = await sql('select status, correct_option_ids from questions where id = $1', [rumbleWinnerQ.id]);
  const { rows: srcOpts } = await sql('select key, label from options where id = any($1)', [srcQ.correct_option_ids]);
  const mirrored = new Map<string, KnownAnswer>([[rumbleWinnerQ.id, { state: 'settled', correctKeys: srcOpts.map((o) => o.key), correctLabels: srcOpts.map((o) => o.label) }]]);
  const fOut = await settle(fut.id, mirrored);
  expect(fOut.complete).toBe(true);
  const { rows: [fScore] } = await sql('select points from scores where show_id = $1 and group_id is null and user_id = $2', [fut.id, u1]);
  expect(fScore.points).toBeGreaterThan(25 * 1.4); // picked ~20 days before lock → close to the full +50%
});
