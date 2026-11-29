/** Usernames: chosen at sign-up, unique (any case), validated; existing accounts get one. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';

const db = new Client({ connectionString: process.env.DATABASE_URL });
beforeAll(() => db.connect());
afterAll(() => db.end());

async function signUp(meta: Record<string, string>, email = `${randomUUID().slice(0, 8)}@example.test`) {
  const id = randomUUID();
  await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, email, JSON.stringify(meta)]);
  const { rows: [p] } = await db.query('select username, display_name, name_set from profiles where id = $1', [id]);
  return { id, ...p };
}

test('the chosen username and name are used', async () => {
  const name = `champ${Date.now() % 100000}`;
  expect(await signUp({ username: name, display_name: 'The Champ' })).toMatchObject({ username: name, display_name: 'The Champ', name_set: true });
});

test('a taken username (any case) never blocks sign-up — a numbered one is given instead', async () => {
  const name = `heel${Date.now() % 100000}`;
  await signUp({ username: name });
  const second = await signUp({ username: name.toUpperCase() });
  expect(second.username).not.toBe(name);
  expect(second.username).toMatch(new RegExp(`^${name}\\d{4}$`));
});

test('Google sign-ups get a username from their name', async () => {
  const p = await signUp({ full_name: 'Sam Rivers' });
  expect(p.username).toMatch(/^samrivers/);
  expect(p.display_name).toBe('Sam Rivers');
});

test('availability check: format and taken, case-insensitive; works signed out', async () => {
  const name = `face${Date.now() % 100000}`;
  await signUp({ username: name });
  await db.query('begin');
  await db.query('set local role anon');
  const q = async (u: string) => (await db.query('select username_available($1) as ok', [u])).rows[0].ok;
  expect(await q(name)).toBe(false);
  expect(await q(name.toUpperCase())).toBe(false);
  expect(await q(`${name}x`)).toBe(true);
  expect(await q('ab')).toBe(false);
  expect(await q('has space')).toBe(false);
  await db.query('rollback');
});

test('players can change their own username, but only to a valid free one', async () => {
  const me = await signUp({ username: `mover${Date.now() % 100000}` });
  const other = await signUp({ username: `taken${Date.now() % 100000}` });
  const as = async (sqlText: string, params: unknown[]) => {
    await db.query('begin');
    try {
      await db.query('set local role authenticated');
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [me.id]);
      await db.query(sqlText, params);
      await db.query('commit');
    } catch (e) { await db.query('rollback'); throw e; }
  };
  await expect(as('update profiles set username = $1 where id = $2', [other.username, me.id])).rejects.toThrow(/unique|duplicate/);
  await expect(as('update profiles set username = $1 where id = $2', ['no spaces!', me.id])).rejects.toThrow(/username_format/);
  await as('update profiles set username = $1 where id = $2', [`renamed${Date.now() % 100000}`, me.id]);
});
