/** DEEP CUT: the daily set, answer checking on the server, rarity scoring and what players can see. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';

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
  } catch (e) {
    await sql('rollback');
    throw e;
  }
}
async function user(name: string) {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1, $2)', [id, `${name}-${id.slice(0, 5)}@example.test`]);
  return id;
}
const today = async (u: string) => (await as(u, () => sql('select deepcut_today() as t'))).rows[0].t;
const submit = async (u: string, slot: number, answer: string | null) => (await as(u, () => sql('select deepcut_submit($1, $2) as r', [slot, answer]))).rows[0].r;
const results = async (u: string) => (await as(u, () => sql('select deepcut_results() as r'))).rows[0].r;
/** Correct answers for a slot today, most famous first (test helper, run as the database owner). */
async function answers(slot: number) {
  const { rows } = await sql(
    `select p.id, p.name, p.aliases from deepcut_days d join deepcut_questions q on q.id = d.question_id join deepcut_people p on p.id = any (q.answers)
     where d.day = deepcut_today_date() and d.slot = $1 order by p.fame desc, p.id`, [slot]);
  return rows as { id: string; name: string; aliases: string[] }[];
}

beforeAll(async () => {
  await db.connect();
  await sql(fs.readFileSync(path.join(__dirname, '../../supabase/deepcut_bank.sql'), 'utf8'));
});
afterAll(() => db.end());

test('the bank loads, and every stored name matches the server’s own normalising', async () => {
  const { rows: [c] } = await sql('select (select count(*) from deepcut_people)::int as people, (select count(*) from deepcut_questions where active)::int as qs');
  expect(c.people).toBeGreaterThan(300);
  expect(c.qs).toBeGreaterThan(60);
  const { rows: [bad] } = await sql('select count(*)::int as n from deepcut_people, unnest(aliases) a where deepcut_norm(a) <> a');
  expect(bad.n).toBe(0);
  const { rows: [missing] } = await sql('select count(*)::int as n from deepcut_questions q, unnest(q.answers) a where not exists (select 1 from deepcut_people p where p.id = a)');
  expect(missing.n).toBe(0);
  // running the bank again changes nothing
  await sql(fs.readFileSync(path.join(__dirname, '../../supabase/deepcut_bank.sql'), 'utf8'));
  const { rows: [c2] } = await sql('select count(*)::int as qs from deepcut_questions');
  expect(c2.qs).toBe(c.qs);
});

test('everyone gets the same seven questions: 2 easy, 2 medium, 3 hard (the last one doubled), no answers included', async () => {
  const [a, b] = [await user('dc-a'), await user('dc-b')];
  const ta = await today(a);
  const tb = await today(b);
  expect(ta.questions.map((q: { difficulty: string }) => q.difficulty)).toEqual(['easy', 'easy', 'medium', 'medium', 'hard', 'hard', 'hard']);
  expect(tb.questions.map((q: { prompt: string }) => q.prompt)).toEqual(ta.questions.map((q: { prompt: string }) => q.prompt));
  expect(ta.questions[6].bonus).toBe(true);
  expect(JSON.stringify(ta)).not.toMatch(/answers|source/);
  expect(new Set(ta.questions.map((q: { prompt: string }) => q.prompt)).size).toBe(7);
});

test('players cannot read the questions, answers or other players’ answers directly', async () => {
  const u = await user('dc-snoop');
  await expect(as(u, () => sql('select answers from deepcut_questions'))).rejects.toThrow(/permission denied/);
  await expect(as(u, () => sql('select * from deepcut_days'))).rejects.toThrow(/permission denied/);
  await expect(as(u, () => sql('select * from deepcut_scored(deepcut_today_date())'))).rejects.toThrow(/permission denied/);
  await expect(as(u, () => sql(`insert into deepcut_answers (user_id, day, slot, question_id, correct) select $1, day, slot, question_id, true from deepcut_days limit 1`, [u]))).rejects.toThrow(/permission denied/);
  await expect(as(null, () => sql('select deepcut_today()'))).rejects.toThrow(/permission denied/);
  const other = await user('dc-other');
  await submit(other, 1, (await answers(1))[0].name);
  const { rows } = await as(u, () => sql('select * from deepcut_answers'));
  expect(rows).toHaveLength(0);
  // names list is readable (it's the type-ahead), but it's every wrestler, not today's answers
  const { rows: names } = await as(u, () => sql('select count(*)::int as n from deepcut_people'));
  expect(names[0].n).toBeGreaterThan(300);
});

test('answers are checked on the server: ring names and spelling variants count, wrong and pass score 0, one go each', async () => {
  const u = await user('dc-play');
  const [first] = await answers(2);
  const typed = first.name.toUpperCase().replace(/ /g, '  ') + '!';
  const r = await submit(u, 2, typed);
  expect(r).toMatchObject({ correct: true, name: first.name });
  expect(r.points).toBeGreaterThanOrEqual(10);
  await expect(submit(u, 2, first.name)).rejects.toThrow(/already_answered/);

  const wrong = await submit(u, 3, 'Definitely Not A Wrestler');
  expect(wrong).toMatchObject({ correct: false, points: 0 });
  expect(typeof wrong.example).toBe('string'); // shows one answer that would have counted
  const pass = await submit(u, 4, null);
  expect(pass).toMatchObject({ correct: false, points: 0 });
  await expect(submit(u, 9, 'x')).rejects.toThrow(/question_not_found/);
});

test('rarer answers score more, and the Deep Cut (question 7) is worth double', async () => {
  const pool = await answers(5);
  const [common, rare] = [pool[0], pool[pool.length - 1]];
  const players: string[] = [];
  for (const i of [1, 2, 3, 4]) players.push(await user(`dc-r${i}`));
  for (const p of players.slice(0, 3)) await submit(p, 5, common.name);
  const rareResult = await submit(players[3], 5, rare.name);
  const commonNow = (await today(players[0])).questions[4].mine;
  expect(rareResult.points).toBeGreaterThan(commonNow.points);
  expect(rareResult.share).toBeLessThan(commonNow.share);
  expect(rareResult.top[0]).toMatchObject({ name: common.name, count: 3 });

  const seven = await answers(7);
  const p = await user('dc-seven');
  const r7 = await submit(p, 7, seven[seven.length - 1].name);
  expect(r7.points % 2).toBe(0);
  expect(r7.points).toBeGreaterThanOrEqual(20);
});

test('results: total, how many players you beat, the leaderboard and your streak', async () => {
  const [hi, lo] = [await user('dc-hi'), await user('dc-lo')];
  const pool = await answers(1);
  await submit(hi, 1, pool[pool.length - 1].name);
  await submit(lo, 1, 'nobody at all');
  const r = await results(hi);
  expect(r.total).toBeGreaterThan(0);
  expect(r.beaten).toBeGreaterThanOrEqual(1);
  expect(r.players).toBeGreaterThanOrEqual(2);
  expect(r.streak).toBe(1);
  expect(r.leaders.find((l: { me: boolean }) => l.me)).toBeTruthy();
  expect(r.questions[0].top.length).toBeGreaterThan(0); // answered → you see what others said
  expect(r.questions[5].top).toBeNull(); // not answered yet → still hidden
  // yesterday too → streak 2
  const { rows: [d] } = await sql(`insert into deepcut_days (day, slot, question_id) select deepcut_today_date() - 1, 1, question_id from deepcut_days where day = deepcut_today_date() and slot = 1 returning day`);
  await sql(`insert into deepcut_answers (user_id, day, slot, question_id, correct) select $1, $2, 1, question_id, false from deepcut_days where day = $2 and slot = 1`, [hi, d.day]);
  expect((await results(hi)).streak).toBe(2);
});

test('a new day picks different questions where it can', async () => {
  await sql(`select deepcut_ensure_day(deepcut_today_date() + 1)`);
  const { rows } = await sql(`select count(*)::int as n from deepcut_days a join deepcut_days b on a.question_id = b.question_id where a.day = deepcut_today_date() and b.day = deepcut_today_date() + 1`);
  expect(rows[0].n).toBe(0);
});

test('first players are treated the same as late ones: provisional at first, same final points for the same answer', async () => {
  const pool = await answers(6);
  const early = await user('dc-early');
  const first = await submit(early, 6, pool[1].name);
  expect(first.provisional).toBe(true);
  for (let i = 0; i < 20; i++) await submit(await user(`dc-crowd${i}`), 6, pool[i % 3 === 0 ? 0 : 2].name);
  const late = await user('dc-late');
  const last = await submit(late, 6, pool[1].name);
  expect(last.provisional).toBe(false);
  const earlyNow = (await today(early)).questions[5].mine;
  expect(earlyNow.points).toBe(last.points); // recalculated from the whole day
  expect(earlyNow.provisional).toBe(false);
});

test('the obvious-answer guess learns from earlier days', async () => {
  const pool = await answers(4);
  const target = pool[pool.length - 1];
  const a = await user('dc-learn-a');
  await submit(a, 4, target.name);
  const before = (await today(a)).questions[3].mine;
  // pretend lots of people named them on previous days
  const { rows: [q] } = await sql('select question_id from deepcut_days where day = deepcut_today_date() and slot = 4');
  for (let d = 1; d <= 8; d++) {
    await sql(`insert into deepcut_days (day, slot, question_id) values (deepcut_today_date() - $1::int - 10, 4, $2) on conflict do nothing`, [d, q.question_id]);
    for (let i = 0; i < 5; i++) {
      const u = await user(`dc-hist${d}-${i}`);
      await sql(`insert into deepcut_answers (user_id, day, slot, question_id, person_id, correct) values ($1, deepcut_today_date() - $2::int - 10, 4, $3, $4, true)`, [u, d, q.question_id, target.id]);
    }
  }
  const after = (await today(a)).questions[3].mine; // same crowd today, more history
  expect(after.points).toBeLessThan(before.points);
});

test('every accepted answer can be opened once you have answered — not before', async () => {
  const u = await user('dc-all');
  await expect(as(u, () => sql('select deepcut_all_answers(deepcut_today_date(), 7)'))).rejects.toThrow(/answer_first/);
  const pool = await answers(7);
  await submit(u, 7, pool[0].name);
  const { rows: [r] } = await as(u, () => sql('select deepcut_all_answers(deepcut_today_date(), 7) as a'));
  expect(r.a).toHaveLength(pool.length);
  expect(r.a.find((x: { name: string }) => x.name === pool[0].name).count).toBeGreaterThanOrEqual(1);
  const counts = r.a.map((x: { count: number }) => x.count);
  expect(counts).toEqual([...counts].sort((a: number, b: number) => b - a)); // most-said first
  expect(r.a[r.a.length - 1].count).toBe(0); // the ones nobody said come last
});

test('a question with fewer than 8 answers is never asked, even when it is next in line', async () => {
  const day = 'deepcut_today_date() + 2';
  const { rows: [short] } = await sql(`select id from deepcut_questions where active and difficulty = 'easy' and cardinality(answers) < 8 limit 1`);
  if (!short) {
    // the bank file has none: make one
    await sql(`update deepcut_questions set answers = answers[1:5] where id = (select id from deepcut_questions where active and difficulty = 'easy' limit 1) returning id`);
  }
  const { rows: [s] } = await sql(`select id from deepcut_questions where active and difficulty = 'easy' and cardinality(answers) < 8 limit 1`);
  await sql(`delete from deepcut_days where day = ${day}`);
  await sql(`update deepcut_questions set last_used = deepcut_today_date() where active`);
  await sql(`update deepcut_questions set last_used = null where id = $1`, [s.id]); // first in the queue
  await sql(`select deepcut_ensure_day(${day})`);
  const { rows } = await sql(`select q.id, cardinality(q.answers) as n from deepcut_days d join deepcut_questions q on q.id = d.question_id where d.day = ${day}`);
  expect(rows).toHaveLength(7);
  expect(rows.map((r) => r.id)).not.toContain(s.id);
  for (const r of rows) expect(r.n).toBeGreaterThanOrEqual(8);
});

describe('the DEEP CUT bank file', () => {
  it('loads with accents intact (it is plain ASCII, so pasting never garbles it) and has 100+ questions', async () => {
    const { rows: [p] } = await sql(`select name from deepcut_people where id = 'finn balor'`);
    expect(p.name).toBe('Finn Bálor');
    const { rows: [n] } = await sql(`select count(*)::int as n from deepcut_questions where active`);
    expect(n.n).toBeGreaterThanOrEqual(100);
  });
});
