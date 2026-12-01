/** supabase/doctor.sql runs cleanly, repairs missing profiles and sets the admin flag. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';

const db = new Client({ connectionString: process.env.DATABASE_URL });
beforeAll(() => db.connect());
afterAll(() => db.end());

test('doctor repairs and reports', async () => {
  const id = randomUUID();
  const email = `Doc${id.slice(0, 6)}@Example.test`;
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  await db.query('delete from profiles where id = $1', [id]); // an account made before the tables existed
  const sql = readFileSync('supabase/doctor.sql', 'utf8').replace("lower('you@example.com')", `lower('${email.toLowerCase()}')`);
  const results = await db.query(sql);
  const checklist = (Array.isArray(results) ? results.at(-1) : results).rows;
  const { rows: [p] } = await db.query('select is_admin from profiles where id = $1', [id]);
  expect(p.is_admin).toBe(true);
  const byName = Object.fromEntries(checklist.map((r: { check_name: string; result: string }) => [r.check_name, r.result]));
  expect(byName['accounts have profiles']).toBe('✅');
  expect(byName['at least one admin']).toBe('✅');
  expect(byName['update 6: group host tools']).toBe('✅');
  expect(byName['DEEP CUT']).toBe('✅');
  expect(byName['DEEP CUT questions loaded']).toMatch(/✅|❌ run supabase\/deepcut_bank.sql/);
  expect(byName['automatic 15-minute schedule set up']).toMatch(/❌/); // no pg_cron in the test database — reported, not crashed
  expect(byName['autopilot ran by itself in the last hour']).toMatch(/❌/);
});
