/** Sports Brain: hit-rate percentiles across the three apps, added up. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';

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
  } catch (e) { await sql('rollback'); throw e; }
}
async function user(name: string) {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1, $2)', [id, `${name}-${id.slice(0, 5)}@example.test`]);
  await sql('update profiles set display_name = $2 where id = $1', [id, name]);
  return id;
}

beforeAll(async () => {
  await db.connect();
  // stand-ins for the neighbour apps' tables (only what Sports Brain reads)
  await sql(`
    create schema if not exists grandpix;
    create table grandpix.sessions (id uuid primary key, scheduled_start timestamptz);
    create table grandpix.questions (id uuid primary key, session_id uuid, status text, correct_option_ids uuid[] default '{}', void_option_ids uuid[] default '{}');
    create table grandpix.picks (user_id uuid, question_id uuid, option_id uuid);
    create schema if not exists lomo;
    create table lomo.matches (id int primary key, kickoff timestamptz, home_goals int, away_goals int);
    create table lomo.predictions (user_id uuid, match_id int, home int, away int);
    create function lomo.match_final(m lomo.matches) returns boolean language sql immutable as 'select m.home_goals is not null';
    create function lomo.match_points(ph int, pa int, h int, a int) returns int language sql immutable as 'select case when sign(ph - pa) = sign(h - a) then 1 else 0 end';
  `);
});
afterAll(() => db.end());

/** n calls in Grand Pix, `right` of them correct */
async function gp(uid: string, n: number, right: number) {
  const s = randomUUID();
  await sql('insert into grandpix.sessions values ($1, now() - interval \'3 days\')', [s]);
  for (let i = 0; i < n; i++) {
    const q = randomUUID(); const good = randomUUID();
    await sql(`insert into grandpix.questions (id, session_id, status, correct_option_ids) values ($1, $2, 'settled', $3)`, [q, s, [good]]);
    await sql('insert into grandpix.picks values ($1, $2, $3)', [uid, q, i < right ? good : randomUUID()]);
  }
}
let mid = 1;
async function lomo(uid: string, n: number, right: number) {
  for (let i = 0; i < n; i++) {
    const id = mid++;
    await sql(`insert into lomo.matches values ($1, now() - interval '2 days', 2, 1)`, [id]);
    await sql('insert into lomo.predictions values ($1, $2, $3, $4)', [uid, id, i < right ? 1 : 0, i < right ? 0 : 2]);
  }
}

describe('Sports Brain', () => {
  it('ranks by the three app percentiles added up; needs 10 calls in an app to count there', async () => {
    const [a, b, c] = [await user('Ada'), await user('Bo'), await user('Cy')];
    await gp(a, 10, 9); await gp(b, 10, 5); await gp(c, 4, 4);
    await lomo(a, 10, 3); await lomo(b, 12, 11);
    const rows = (await as(c, () => sql('select rank, display_name, brain, apps, wrestling, f1, football from sports_brain(10)'))).rows;
    expect(rows).toEqual([
      { rank: 1, display_name: 'Ada', brain: 150, apps: 2, wrestling: null, f1: 100, football: 50 },
      { rank: 1, display_name: 'Bo', brain: 150, apps: 2, wrestling: null, f1: 50, football: 100 },
    ]);
    // the limit still shows you
    expect((await as(b, () => sql('select display_name from sports_brain(1)'))).rows.map((r) => r.display_name).sort()).toEqual(['Ada', 'Bo']);
  });
});
