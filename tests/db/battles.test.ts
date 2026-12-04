/** Weekly battles: one friend a week, on for both of you. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';

const db = new Client({ connectionString: process.env.DATABASE_URL });
const sql = (text: string, params: unknown[] = []) => db.query(text, params);
async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await sql('begin');
  try {
    await sql(`set local role ${uid ? 'authenticated' : 'anon'}`);
    if (uid) await sql(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    const out = await fn();
    await sql('commit');
    return out;
  } catch (e) { await sql('rollback'); throw e; }
}
async function user(name: string) {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1, $2)', [id, `${name}-${id.slice(0, 5)}@example.test`]);
  return id;
}
const errorOf = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);

beforeAll(() => db.connect());
afterAll(() => db.end());

async function friends(a: string, b: string) {
  await as(a, () => sql('select friend_request($1)', [b]));
  await as(b, () => sql('select friend_respond($1, true)', [a]));
}

describe('weekly battles', () => {
  it('take on a friend: on for both of you, one each a week, only friends, only you two can see it', async () => {
    const [a, b, c, d] = [await user('wb1'), await user('wb2'), await user('wb3'), await user('wb4')];
    await friends(a, b);
    await friends(c, b);
    await friends(c, d);
    expect(await errorOf(as(a, () => sql('select start_battle($1)', [d])))).toMatch(/not_friends/);
    const week = (await as(a, () => sql('select start_battle($1) w', [b]))).rows[0].w;
    expect(week).toEqual((await sql('select battle_week() w')).rows[0].w);
    // b is taken this week; a can't start a second one
    expect(await errorOf(as(c, () => sql('select start_battle($1)', [b])))).toMatch(/friend_busy/);
    expect(await errorOf(as(b, () => sql('select start_battle($1)', [c])))).toMatch(/already_battling/);
    await as(c, () => sql('select start_battle($1)', [d]));
    expect((await as(b, () => sql('select user_a, user_b, started_by from battles'))).rows).toEqual([{ user_a: [a, b].sort()[0], user_b: [a, b].sort()[1], started_by: a }]);
    expect((await as(d, () => sql('select count(*)::int n from battles'))).rows[0].n).toBe(1);
    expect(await errorOf(as(a, () => sql(`insert into battles (week, user_a, user_b, started_by) values (current_date, $1, $2, $1)`, [[a, d].sort()[0], [a, d].sort()[1]])))).toMatch(/permission denied/);
    expect(await errorOf(as(null, () => sql('select start_battle($1)', [b])))).toMatch(/permission denied|not_signed_in/);
  });
});
