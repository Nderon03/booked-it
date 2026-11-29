/** The weekly schedule: right UTC times across daylight saving, idempotent, cancelled shows stay gone. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';

const db = new Client({ connectionString: process.env.DATABASE_URL });
beforeAll(() => db.connect());
afterAll(() => db.end());

test('plan_shows creates Raw on Mondays and SmackDown on Fridays at 8pm Eastern, once each', async () => {
  await db.query('delete from shows where auto_managed');
  const { rows: [{ plan_shows: made }] } = await db.query('select plan_shows(14)');
  expect(made).toBeGreaterThanOrEqual(3);
  const { rows } = await db.query(`select kind, title, starts_at, ends_at, auto_key, source_page, status, result_source_urls from shows where auto_managed order by starts_at`);
  for (const r of rows) {
    const local = new Date(r.starts_at).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' });
    expect(local).toBe(r.kind === 'raw' ? 'Mon 8:00 PM' : 'Fri 8:00 PM'); // correct in winter and summer time
    expect(r.status).toBe('draft');
    expect(r.result_source_urls[0]).toBe(`https://www.wwe.com${r.source_page}/results`);
    expect(new Date(r.ends_at).getTime() - new Date(r.starts_at).getTime()).toBe(2 * 3600_000);
  }
  // running again changes nothing
  const { rows: [{ plan_shows: again }] } = await db.query('select plan_shows(14)');
  expect(again).toBe(0);
});

test('a cancelled show is hidden from players and never recreated', async () => {
  const { rows: [s] } = await db.query(`select id, auto_key from shows where auto_managed order by starts_at limit 1`);
  await db.query(`update shows set cancelled = true, status = 'published' where id = $1`, [s.id]);
  await db.query('select plan_shows(14)');
  const { rows } = await db.query('select count(*)::int as n from shows where auto_key = $1', [s.auto_key]);
  expect(rows[0].n).toBe(1);

  const u = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [u, `c${u.slice(0, 6)}@example.test`]);
  await db.query('begin');
  await db.query('set local role authenticated');
  await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [u]);
  const seen = await db.query('select id from shows where id = $1', [s.id]);
  await db.query('rollback');
  expect(seen.rows).toHaveLength(0);
});

test('players cannot run the planner or read suggestions', async () => {
  const u = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [u, `p${u.slice(0, 6)}@example.test`]);
  await db.query('begin');
  await db.query('set local role authenticated');
  await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [u]);
  await expect(db.query('select plan_shows(14)')).rejects.toThrow(/permission denied/);
  await db.query('rollback');
  await db.query('begin');
  await db.query('set local role authenticated');
  await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [u]);
  const { rows } = await db.query('select * from match_suggestions');
  await db.query('rollback');
  expect(rows).toHaveLength(0);
});

test('players see upcoming auto shows ("card coming soon") but never a draft card, or manual drafts', async () => {
  const u = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [u, `v${u.slice(0, 6)}@example.test`]);
  const { rows: [auto] } = await db.query(`insert into shows (kind, title, starts_at, ends_at, status, auto_managed, auto_key) values ('raw', 'Auto', now() + interval '3 days', now() + interval '3 days 2 hours', 'draft', true, $1) returning id`, [`raw-vis-${u.slice(0, 6)}`]);
  const { rows: [manual] } = await db.query(`insert into shows (kind, title, starts_at, ends_at, status) values ('ple', 'Manual draft', now() + interval '3 days', now() + interval '3 days 2 hours', 'draft') returning id`);
  await db.query(`insert into questions (show_id, key, kind, prompt) values ($1, 'k', 'winner', 'Q')`, [auto.id]);
  await db.query('begin');
  await db.query('set local role authenticated');
  await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [u]);
  const shows = await db.query('select id from shows where id = any($1)', [[auto.id, manual.id]]);
  const qs = await db.query('select id from questions where show_id = $1', [auto.id]);
  await db.query('rollback');
  expect(shows.rows.map((r) => r.id)).toEqual([auto.id]);
  expect(qs.rows).toHaveLength(0);
});

test('every match type in the registry is accepted by the database', async () => {
  const { rows: [s] } = await db.query(`insert into shows (kind, title, starts_at, ends_at) values ('ple', 'Types', now() + interval '9 days', now() + interval '9 days 4 hours') returning id`);
  const types = ['standard', 'no_dq', 'ladder', 'cage', 'hell_in_a_cell', 'tlc', 'i_quit', 'last_man_standing', 'submission_match', 'elimination', 'survivor_series', 'elimination_chamber', 'wargames', 'mitb_ladder', 'battle_royal', 'gauntlet', 'rumble'];
  for (const [i, t] of types.entries()) await db.query(`insert into matches (show_id, key, sort, stipulation, sides) values ($1, $2, $3, $4, '[]')`, [s.id, `m${i}`, i, t]);
  await expect(db.query(`insert into matches (show_id, key, stipulation, sides) values ($1, 'bad', 'not_a_type', '[]')`, [s.id])).rejects.toThrow(/check/);
});
