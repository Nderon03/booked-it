/**
 * Late picks (supabase/migrations/20261231000001_late_picks.sql): after the bell, a match with no
 * result yet stays open for a first pick; never a change, never the Lock, never long matches,
 * pre-taped or early-closed cards.
 */
import { Client } from 'pg';
import { randomUUID } from 'crypto';

const db = new Client({ connectionString: process.env.DATABASE_URL });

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
const sql = (text: string, params: unknown[] = []) => db.query(text, params);

async function user() {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1, $2)', [id, `${id}@example.test`]);
  return id;
}

/** A live show that started `minutesAgo` ago, with one match of this type and its winner question. */
async function card(opts: { minutesAgo?: number; stipulation?: string; kind?: string; taped?: boolean } = {}) {
  const starts = new Date(Date.now() - (opts.minutesAgo ?? 30) * 60_000);
  const { rows: [s] } = await sql(
    `insert into shows (kind, title, starts_at, ends_at, taping_starts_at, status) values ($1, 'Late show', $2, $2::timestamptz + interval '3 hours', $3, 'published') returning id`,
    [opts.kind ?? 'ple', starts, opts.taped ? new Date(starts.getTime() - 3600_000) : null],
  );
  await sql(`insert into matches (show_id, key, stipulation, sides) values ($1, 'main', $2, '[]')`, [s.id, opts.stipulation ?? 'standard']);
  const { rows: [q] } = await sql(`insert into questions (show_id, key, match_key, kind, prompt) values ($1, 'main:winner', 'main', 'winner', 'Who wins?') returning id`, [s.id]);
  const { rows: [w] } = await sql(`insert into questions (show_id, key, kind, prompt) values ($1, 'show:changes', 'title_changes', 'How many?') returning id`, [s.id]);
  const { rows: o } = await sql(`insert into options (question_id, key, label, points) values ($1, 'a', 'A', 10), ($1, 'b', 'B', 10), ($2, '0', '0', 10) returning id`, [q.id, w.id]);
  return { show: s.id as string, q: q.id as string, wide: w.id as string, a: o[0].id as string, b: o[1].id as string, zero: o[2].id as string };
}

const pick = (u: string, q: string, o: string, lock = false) => as(u, () => sql('select submit_pick($1, $2, $3)', [q, o, lock]));
const open = async (u: string, show: string) => (await as(u, () => sql('select late_open($1) as id', [show]))).rows.map((r) => r.id);

beforeAll(() => db.connect());
afterAll(() => db.end());

describe('late picks', () => {
  it('a match still to come can be picked after the bell, once', async () => {
    const u = await user();
    const c = await card();
    expect(await open(u, c.show)).toEqual([c.q]);
    await pick(u, c.q, c.a);
    expect(await open(u, c.show)).toEqual([]);
    await expect(pick(u, c.q, c.b)).rejects.toThrow(/picks_locked/);
  });

  it('a pick made before the bell cannot be changed after it', async () => {
    const u = await user();
    const c = await card({ minutesAgo: -10 });
    await pick(u, c.q, c.a);
    await sql(`update shows set starts_at = now() - interval '5 minutes' where id = $1`, [c.show]);
    await expect(pick(u, c.q, c.b)).rejects.toThrow(/picks_locked/);
  });

  it('never the Lock, and never card-wide questions', async () => {
    const u = await user();
    const c = await card();
    await expect(pick(u, c.q, c.a, true)).rejects.toThrow(/picks_locked/);
    await expect(pick(u, c.wide, c.zero)).rejects.toThrow(/picks_locked/);
  });

  it('closes as soon as a site reports the match', async () => {
    const u = await user();
    const c = await card();
    await sql(`insert into result_reports (question_id, source, answer) values ($1, 'source:x', $2)`, [c.q, JSON.stringify([c.a])]);
    expect(await open(u, c.show)).toEqual([]);
    await expect(pick(u, c.q, c.a)).rejects.toThrow(/picks_locked/);
  });

  it('a site that can\'t tell yet keeps it open', async () => {
    const u = await user();
    const c = await card();
    await sql(`insert into result_reports (question_id, source, answer) values ($1, 'source:x', null)`, [c.q]);
    await pick(u, c.q, c.a);
  });

  it('never for long matches, pre-taped shows, futures, or once the show has ended', async () => {
    const u = await user();
    for (const c of [await card({ stipulation: 'rumble' }), await card({ stipulation: 'elimination_chamber' }), await card({ taped: true }), await card({ kind: 'futures' }), await card({ minutesAgo: 200 })]) {
      expect(await open(u, c.show)).toEqual([]);
      await expect(pick(u, c.q, c.a)).rejects.toThrow(/picks_locked/);
    }
  });

  it('a card that closed at its Kickoff pre-show keeps late picks (not the Kickoff match itself)', async () => {
    const u = await user();
    const c = await card();
    await sql(`update shows set locked_early_at = starts_at - interval '60 minutes' where id = $1`, [c.show]);
    expect(await open(u, c.show)).toEqual([]); // no Kickoff match on the card: that's an admin lock
    await sql(`insert into matches (show_id, key, stipulation, sides, is_kickoff) values ($1, 'pre', 'standard', '[]', true)`, [c.show]);
    expect(await open(u, c.show)).toEqual([c.q]);
    await sql(`update matches set is_kickoff = true where show_id = $1 and key = 'main'`, [c.show]);
    expect(await open(u, c.show)).toEqual([]);
  });

  it('not on a card an admin closed early', async () => {
    const u = await user();
    const c = await card();
    await sql(`update shows set locked_early_at = now() - interval '40 minutes' where id = $1`, [c.show]);
    await expect(pick(u, c.q, c.a)).rejects.toThrow(/picks_locked/);
  });
});
