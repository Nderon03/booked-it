/**
 * Database rules, tested against real Postgres (run with scripts/test-db.sh).
 * These are the guarantees players rely on: picks lock on the server clock, nobody sees other
 * picks early, nobody can write scores or make themselves admin.
 */
import { Client } from 'pg';
import { randomUUID } from 'crypto';

const db = new Client({ connectionString: process.env.DATABASE_URL });

async function as<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query('begin');
  try {
    await db.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    if (uid) await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    const out = await fn();
    await db.query('commit');
    return out;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}
const sql = (text: string, params: unknown[] = []) => db.query(text, params);

async function user(name: string) {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1, $2)', [id, `${name}@example.test`]);
  return id;
}

/** A published show with one question (two options). minutesToLock < 0 → already locked. */
async function show(minutesToLock: number, extra: { taping?: number } = {}) {
  const starts = new Date(Date.now() + minutesToLock * 60_000);
  const taping = extra.taping !== undefined ? new Date(Date.now() + extra.taping * 60_000) : null;
  const { rows: [s] } = await sql(
    `insert into shows (kind, title, starts_at, ends_at, taping_starts_at, status) values ('raw', 'Test show', $1, $1::timestamptz + interval '3 hours', $2, 'published') returning id, locks_at`,
    [starts, taping],
  );
  const { rows: [q] } = await sql(`insert into questions (show_id, key, kind, prompt) values ($1, 'm:winner', 'winner', 'Who wins?') returning id`, [s.id]);
  const { rows: [q2] } = await sql(`insert into questions (show_id, key, kind, prompt) values ($1, 'm:finish', 'finish', 'How?') returning id`, [s.id]);
  const { rows: opts } = await sql(`insert into options (question_id, key, label, points) values ($1, 'a', 'A', 10), ($1, 'b', 'B', 10), ($2, 'pin', 'Pin', 10) returning id`, [q.id, q2.id]);
  return { showId: s.id as string, locksAt: s.locks_at as Date, q: q.id as string, q2: q2.id as string, a: opts[0].id as string, b: opts[1].id as string, pin: opts[2].id as string };
}

beforeAll(() => db.connect());
afterAll(() => db.end());

describe('picks', () => {
  it('can be made and changed before the lock', async () => {
    const u = await user('p1');
    const s = await show(60);
    await as(u, () => sql('select submit_pick($1, $2, false)', [s.q, s.a]));
    await as(u, () => sql('select submit_pick($1, $2, false)', [s.q, s.b]));
    const { rows } = await sql('select option_id from picks where user_id = $1', [u]);
    expect(rows).toEqual([{ option_id: s.b }]);
  });

  it('are rejected after the lock, on the server clock', async () => {
    const u = await user('p2');
    const s = await show(-1);
    await expect(as(u, () => sql('select submit_pick($1, $2, false)', [s.q, s.a]))).rejects.toThrow(/picks_locked/);
  });

  it('pre-taped shows lock at taping time, even if the air time is later', async () => {
    const u = await user('p3');
    const s = await show(24 * 60, { taping: -10 });
    await expect(as(u, () => sql('select submit_pick($1, $2, false)', [s.q, s.a]))).rejects.toThrow(/picks_locked/);
  });

  it('admin emergency lock closes picks immediately', async () => {
    const u = await user('p4');
    const s = await show(60);
    await sql('update shows set locked_early_at = now() - interval \'1 second\' where id = $1', [s.showId]);
    await expect(as(u, () => sql('select submit_pick($1, $2, false)', [s.q, s.a]))).rejects.toThrow(/picks_locked/);
  });

  it('cannot use an option from another question', async () => {
    const u = await user('p5');
    const s = await show(60);
    await expect(as(u, () => sql('select submit_pick($1, $2, false)', [s.q, s.pin]))).rejects.toThrow(/invalid_option/);
  });

  it('cannot be written directly (only through submit_pick)', async () => {
    const u = await user('p6');
    const s = await show(60);
    await expect(as(u, () => sql('insert into picks (user_id, question_id, option_id, show_id) values ($1, $2, $3, $4)', [u, s.q, s.a, s.showId]))).rejects.toThrow(/permission denied/);
  });

  it('only one Lock per card: locking another question moves it', async () => {
    const u = await user('p7');
    const s = await show(60);
    await as(u, () => sql('select submit_pick($1, $2, true)', [s.q, s.a]));
    await as(u, () => sql('select submit_pick($1, $2, true)', [s.q2, s.pin]));
    const { rows } = await sql('select question_id from picks where user_id = $1 and is_lock', [u]);
    expect(rows).toEqual([{ question_id: s.q2 }]);
  });

  it('other people’s picks are hidden until the lock', async () => {
    const [u1, u2] = [await user('h1'), await user('h2')];
    const s = await show(60);
    await as(u1, () => sql('select submit_pick($1, $2, false)', [s.q, s.a]));
    const before = await as(u2, () => sql('select * from picks where question_id = $1', [s.q]));
    expect(before.rows).toHaveLength(0);
    await expect(as(u2, () => sql('select * from pick_split($1)', [s.showId]))).rejects.toThrow(/not_locked_yet/);
    await sql('update shows set locked_early_at = now() - interval \'1 second\' where id = $1', [s.showId]);
    const after = await as(u2, () => sql('select * from picks where question_id = $1', [s.q]));
    expect(after.rows).toHaveLength(1);
  });

  it('draft shows are invisible and cannot be picked', async () => {
    const u = await user('d1');
    const s = await show(60);
    await sql(`update shows set status = 'draft' where id = $1`, [s.showId]);
    const { rows } = await as(u, () => sql('select * from shows where id = $1', [s.showId]));
    expect(rows).toHaveLength(0);
    await expect(as(u, () => sql('select submit_pick($1, $2, false)', [s.q, s.a]))).rejects.toThrow(/question_not_found/);
  });
});

describe('groups', () => {
  it('create, join by code, see each other; outsiders see nothing', async () => {
    const [owner, friend, outsider] = [await user('g1'), await user('g2'), await user('g3')];
    const { rows: [g] } = await as(owner, () => sql('select * from create_group($1)', ['The Locker Room']));
    expect(g.invite_code).toMatch(/^[A-Z2-9]{6}$/);
    await as(friend, () => sql('select join_group($1)', [g.invite_code.toLowerCase()]));
    const members = await as(friend, () => sql('select user_id from memberships where group_id = $1', [g.id]));
    expect(members.rows).toHaveLength(2);
    const seen = await as(outsider, () => sql('select * from groups where id = $1', [g.id]));
    expect(seen.rows).toHaveLength(0);
    await expect(as(outsider, () => sql('select join_group($1)', ['NOPE99']))).rejects.toThrow(/invalid_code/);
  });

  it('leaving keeps history (left_at), rejoining starts a fresh membership', async () => {
    const [owner, friend] = [await user('l1'), await user('l2')];
    const { rows: [g] } = await as(owner, () => sql('select * from create_group($1)', ['Leavers']));
    await as(friend, () => sql('select join_group($1)', [g.invite_code]));
    await as(friend, () => sql('select leave_group($1)', [g.id]));
    const { rows: [m] } = await sql('select left_at from memberships where group_id = $1 and user_id = $2', [g.id, friend]);
    expect(m.left_at).not.toBeNull();
    await as(friend, () => sql('select join_group($1)', [g.invite_code]));
    const { rows: [m2] } = await sql('select left_at from memberships where group_id = $1 and user_id = $2', [g.id, friend]);
    expect(m2.left_at).toBeNull();
  });
});

describe('protected data', () => {
  it('nobody can make themselves admin', async () => {
    const u = await user('a1');
    await expect(as(u, () => sql('update profiles set is_admin = true where id = $1', [u]))).rejects.toThrow(/permission denied/);
    await as(u, () => sql(`update profiles set display_name = 'Booker' where id = $1`, [u]));
    const { rows: [p] } = await sql('select display_name, is_admin from profiles where id = $1', [u]);
    expect(p).toEqual({ display_name: 'Booker', is_admin: false });
  });

  it('players cannot write scores, results or settle a show', async () => {
    const u = await user('a2');
    const s = await show(-60);
    await expect(as(u, () => sql('insert into scores (show_id, user_id, points, correct, bold_correct, first_pick_at) values ($1, $2, 999, 9, 9, now())', [s.showId, u]))).rejects.toThrow(/permission denied/);
    await expect(as(u, () => sql(`insert into result_reports (question_id, source, answer) values ($1, 'me', $2)`, [s.q, JSON.stringify([s.a])]))).rejects.toThrow(/row-level security/);
    await expect(as(u, () => sql(`select apply_settlement($1, '[]', '[]', $2)`, [s.showId, u]))).rejects.toThrow(/permission denied/);
  });

  it('admins can manage cards and record results', async () => {
    const admin = await user('a3');
    await sql('update profiles set is_admin = true where id = $1', [admin]);
    const s = await show(-60);
    await as(admin, () => sql(`insert into result_reports (question_id, source, answer, is_admin) values ($1, 'admin', $2, true)`, [s.q, JSON.stringify([s.a])]));
    await as(admin, () => sql(`update shows set title = 'Renamed' where id = $1`, [s.showId]));
  });

  it('apply_settlement writes answers + scores atomically and replaces old scores', async () => {
    const u = await user('a4');
    const s = await show(-60);
    const scores = (pts: number) => JSON.stringify([{ group_id: null, user_id: u, points: pts, correct: 1, bold_correct: 0, first_pick_at: new Date().toISOString(), breakdown: [] }]);
    const qs = JSON.stringify([{ id: s.q, status: 'settled', correct_option_ids: [s.a], resolved_by: 'sources' }, { id: s.q2, status: 'void', correct_option_ids: [], void_reason: 'x' }]);
    await sql('select apply_settlement($1, $2, $3, null)', [s.showId, qs, scores(10)]);
    await sql('select apply_settlement($1, $2, $3, null)', [s.showId, qs, scores(25)]);
    const { rows } = await sql('select points from scores where show_id = $1', [s.showId]);
    expect(rows).toEqual([{ points: 25 }]);
    const { rows: [q] } = await sql('select status, correct_option_ids from questions where id = $1', [s.q]);
    expect(q).toEqual({ status: 'settled', correct_option_ids: [s.a] });
  });
});

describe('new accounts', () => {
  it('email sign-ups are asked for a name; Google sign-ups use their real name', async () => {
    const a = randomUUID();
    await sql('insert into auth.users (id, email) values ($1, $2)', [a, 'jdoe84@example.test']);
    const b = randomUUID();
    await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, '{"full_name": "Sam Rivers"}')`, [b, 'sam@example.test']);
    const { rows } = await sql('select id, display_name, name_set from profiles where id = any($1)', [[a, b]]);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId[a]).toMatchObject({ display_name: 'jdoe84', name_set: false });
    expect(byId[b]).toMatchObject({ display_name: 'Sam Rivers', name_set: true });
  });

  it('players can mark their own name as set, but still not make themselves admin', async () => {
    const u = await user('n1');
    await as(u, () => sql(`update profiles set display_name = 'Nia', name_set = true where id = $1`, [u]));
    await expect(as(u, () => sql('update profiles set is_admin = true where id = $1', [u]))).rejects.toThrow(/permission denied/);
  });
});
