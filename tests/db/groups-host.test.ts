/** Group hosts: manage the group; members: see who has picked (never what) before the bell. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';

const db = new Client({ connectionString: process.env.DATABASE_URL });
beforeAll(() => db.connect());
afterAll(() => db.end());

async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await db.query('begin');
  try {
    await db.query('set local role authenticated');
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    const out = await fn();
    await db.query('commit');
    return out;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}
async function user() {
  const id = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `h${id.slice(0, 8)}@example.test`]);
  return id;
}

test('host tools work for the host only', async () => {
  const [host, mate, other] = [await user(), await user(), await user()];
  const { rows: [g] } = await as(host, () => db.query(`select * from create_group('Crew')`));
  await as(mate, () => db.query('select join_group($1)', [g.invite_code]));

  await expect(as(mate, () => db.query(`select rename_group($1, 'Hijacked')`, [g.id]))).rejects.toThrow(/host_only/);
  await expect(as(mate, () => db.query('select remove_member($1, $2)', [g.id, host]))).rejects.toThrow(/host_only/);
  await expect(as(other, () => db.query('select delete_group($1)', [g.id]))).rejects.toThrow(/host_only/);

  await as(host, () => db.query(`select rename_group($1, 'The Crew')`, [g.id]));
  const { rows: [{ reset_invite_code: code }] } = await as(host, () => db.query('select reset_invite_code($1)', [g.id]));
  expect(code).not.toBe(g.invite_code);
  await expect(as(other, () => db.query('select join_group($1)', [g.invite_code]))).rejects.toThrow(/invalid_code/); // old code is dead

  await as(host, () => db.query('select remove_member($1, $2)', [g.id, mate]));
  const { rows } = await db.query('select left_at from memberships where group_id = $1 and user_id = $2', [g.id, mate]);
  expect(rows[0].left_at).not.toBeNull();
});

test('when the host leaves, the longest-standing member becomes host', async () => {
  const [host, first, second] = [await user(), await user(), await user()];
  const { rows: [g] } = await as(host, () => db.query(`select * from create_group('Handover')`));
  await as(first, () => db.query('select join_group($1)', [g.invite_code]));
  await db.query(`update memberships set joined_at = now() - interval '2 days' where group_id = $1 and user_id = $2`, [g.id, first]);
  await as(second, () => db.query('select join_group($1)', [g.invite_code]));
  await as(host, () => db.query('select leave_group($1)', [g.id]));
  const { rows } = await db.query(`select user_id from memberships where group_id = $1 and role = 'owner' and left_at is null`, [g.id]);
  expect(rows).toEqual([{ user_id: first }]);
});

test('members see who has picked — counts only — and outsiders see nothing', async () => {
  const [host, mate, outsider] = [await user(), await user(), await user()];
  const { rows: [g] } = await as(host, () => db.query(`select * from create_group('Progress')`));
  await as(mate, () => db.query('select join_group($1)', [g.invite_code]));
  const { rows: [s] } = await db.query(`insert into shows (kind, title, starts_at, ends_at, status) values ('raw', 'P', now() + interval '1 day', now() + interval '1 day 2 hours', 'published') returning id`);
  const { rows: [q] } = await db.query(`insert into questions (show_id, key, kind, prompt) values ($1, 'k', 'winner', 'Who?') returning id`, [s.id]);
  const { rows: [o] } = await db.query(`insert into options (question_id, key, label, points) values ($1, 'a', 'A', 10) returning id`, [q.id]);
  await as(mate, () => db.query('select submit_pick($1, $2, true)', [q.id, o.id]));

  const { rows } = await as(host, () => db.query('select * from group_pick_progress($1, $2)', [g.id, s.id]));
  const mine = Object.fromEntries(rows.map((r) => [r.user_id, r]));
  expect(mine[mate]).toMatchObject({ picks: 1, has_lock: true });
  expect(mine[host]).toMatchObject({ picks: 0, has_lock: false });
  expect(Object.keys(rows[0])).toEqual(['user_id', 'picks', 'has_lock', 'confirmed']); // never which option
  await expect(as(outsider, () => db.query('select * from group_pick_progress($1, $2)', [g.id, s.id]))).rejects.toThrow(/not_a_member/);
});
