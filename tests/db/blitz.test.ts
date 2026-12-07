/** BLITZ against real Postgres: head to head on one question, 60 seconds, a point per right answer. */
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
const errorOf = (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);

beforeAll(async () => {
  await db.connect();
  await sql(fs.readFileSync(path.join(__dirname, '../../supabase/deepcut_bank.sql'), 'utf8'));
});
afterAll(() => db.end());

type Player = { name: string; me: boolean; state: string; score: number | null; guesses: { name: string; correct: boolean }[] | null };
type View = { id: string; code: string; prompt: string | null; can_join: boolean; finished: boolean; players: Player[]; missed: string[] | null; pool: number };
const call = <T>(u: string, fn: string, ...args: unknown[]) =>
  as(u, async () => (await sql(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as r`, args)).rows[0].r as T);
const answersOf = async (code: string) => (await sql(`select q.answers, (select array_agg(e.name order by e.fame desc, e.name) from deepcut_people e where e.id = any (q.answers)) as names from blitz_games g join deepcut_questions q on q.id = g.question_id where g.code = $1`, [code])).rows[0] as { answers: string[]; names: string[] };

describe('BLITZ', () => {
  it('the question stays hidden until you start; a point per right answer; no repeats', async () => {
    const a = await user('bz1');
    const { code } = await call<{ code: string }>(a, 'blitz_create');
    expect(code).toMatch(/^[0-9A-F]{6}$/);
    const before = await call<View>(a, 'blitz_view', code);
    expect(before.prompt).toBeNull();
    expect(before.pool).toBeGreaterThanOrEqual(12);
    expect(JSON.stringify(before)).not.toMatch(/answers/);
    const started = await call<View>(a, 'blitz_start', code);
    expect(started.prompt).toBeTruthy();
    const { names } = await answersOf(code);
    // any typing of a right answer: capitals, no accents
    const r1 = await call<{ correct: boolean; score: number }>(a, 'blitz_guess', code, names[0].toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
    expect(r1).toMatchObject({ correct: true, score: 1 });
    // rarity doesn't matter: the least famous answer is worth one point too
    const r2 = await call<{ correct: boolean; score: number }>(a, 'blitz_guess', code, names[names.length - 1]);
    expect(r2).toMatchObject({ correct: true, score: 2 });
    expect(await call(a, 'blitz_guess', code, names[0])).toMatchObject({ correct: false, repeat: true });
    expect(await call(a, 'blitz_guess', code, 'not an answer at all')).toMatchObject({ correct: false });
    const done = await call<View>(a, 'blitz_finish', code);
    expect(done.finished).toBe(true);
    expect(done.players[0]).toMatchObject({ me: true, state: 'done', score: 2 });
    expect(done.players[0].guesses).toHaveLength(3);
    expect(done.missed!.length).toBeGreaterThan(0);
    expect(await errorOf(call(a, 'blitz_guess', code, names[1]))).toMatch(/blitz_time_up/);
  });

  it('your friend plays the same question; you see their answers only after your own turn', async () => {
    const a = await user('bz2'); const b = await user('bz3'); const c = await user('bz4');
    const { code } = await call<{ code: string }>(a, 'blitz_create');
    await call(a, 'blitz_start', code);
    const { names } = await answersOf(code);
    await call(a, 'blitz_guess', code, names[0]);
    await call(a, 'blitz_finish', code);
    const lobby = await call<View>(b, 'blitz_view', code);
    expect(lobby.can_join).toBe(true);
    expect(lobby.prompt).toBeNull();
    const them = lobby.players.find((p) => !p.me)!;
    expect(them).toMatchObject({ state: 'done', score: 1, guesses: null }); // the score to beat, not the answers
    const mid = await call<View>(b, 'blitz_start', code);
    expect(mid.prompt).toBe((await call<View>(a, 'blitz_view', code)).prompt);
    await call(b, 'blitz_guess', code, names[1]);
    await call(b, 'blitz_guess', code, names[2]);
    const end = await call<View>(b, 'blitz_finish', code);
    expect(end.players.map((p) => p.score)).toEqual([1, 2]);
    expect(end.players.every((p) => (p.guesses ?? []).length > 0)).toBe(true);
    // head to head: a third person can't get in
    expect((await call<View>(c, 'blitz_view', code)).can_join).toBe(false);
    expect(await errorOf(call(c, 'blitz_start', code))).toMatch(/blitz_full/);
    // both see it in their list
    const mine = await call<{ code: string; my_score: number; them: { score: number } }[]>(a, 'blitz_mine');
    expect(mine.find((g) => g.code === code)).toMatchObject({ my_score: 1, them: { score: 2 } });
  });

  it('the clock is the server’s: starting again doesn’t reset it, and after 60 seconds nothing counts', async () => {
    const a = await user('bz5');
    const { code } = await call<{ code: string }>(a, 'blitz_create');
    await call(a, 'blitz_start', code);
    const startedAt = async () => (await sql(`select p.started_at from blitz_players p join blitz_games g on g.id = p.game_id where g.code = $1`, [code])).rows[0].started_at;
    const s1 = await startedAt();
    await call(a, 'blitz_start', code);
    expect(await startedAt()).toEqual(s1);
    await sql(`update blitz_players p set started_at = now() - interval '70 seconds' from blitz_games g where g.id = p.game_id and g.code = $1`, [code]);
    const { names } = await answersOf(code);
    expect(await errorOf(call(a, 'blitz_guess', code, names[0]))).toMatch(/blitz_time_up/);
    expect((await call<View>(a, 'blitz_view', code)).finished).toBe(true);
  });

  it('players can’t read the tables directly; signed-out visitors get nothing', async () => {
    const a = await user('bz6');
    await call(a, 'blitz_create');
    expect(await errorOf(as(a, () => sql('select * from blitz_guesses')))).toMatch(/permission denied/);
    expect(await errorOf(as(null, () => sql('select blitz_create()')))).toMatch(/permission denied|not_signed_in/);
  });

  it('a rematch is a new game; only players of the old one can start it', async () => {
    const a = await user('bz7'); const b = await user('bz8');
    const g = await call<{ id: string; code: string }>(a, 'blitz_create');
    const r = await call<{ id: string; code: string }>(a, 'blitz_create', g.id);
    expect(r.code).not.toBe(g.code);
    expect(await errorOf(call(b, 'blitz_create', g.id))).toMatch(/not_your_game/);
  });
});
