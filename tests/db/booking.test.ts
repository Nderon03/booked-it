/** Book It Yourself: draft the card before WWE announces it; booked matches that turn up score. */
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
const side = (...names: string[]) => ({ label: names.join(' & '), names });

beforeAll(() => db.connect());
afterAll(() => db.end());

describe('Book It Yourself', () => {
  it('books, keeps the first time a matchup was booked, scores only matches booked before WWE announced them', async () => {
    const [a, b] = [await user('bk1'), await user('bk2')];
    const show = (await sql(`insert into shows (kind, title, starts_at, ends_at, status) values ('ple', 'Test Mania', now() + interval '10 days', now() + interval '10 days 5 hours', 'draft') returning id`)).rows[0].id;
    const book = (uid: string, card: unknown) => as(uid, () => sql('select save_booking($1, $2::jsonb)', [show, JSON.stringify(card)]));

    // before anything is announced (and while the show is still a draft)
    expect((await as(a, () => sql('select title, announced, booked from bookable_events() where id = $1', [show]))).rows).toEqual([{ title: 'Test Mania', announced: 0, booked: 0 }]);
    await book(a, [
      { a: ['Cody Rhodes'], b: ['Drew McIntyre'], winner: 'a' },
      { a: ['Rhea Ripley'], b: ['IYO SKY'], winner: 'b' },
      { a: ['Nobody'], b: ['Someone'], winner: null },
    ]);
    const firstAt = (await sql('select card -> 0 ->> $2 as t from bookings where user_id = $1', [a, 'at'])).rows[0].t;

    // WWE announces two matches
    await sql(`insert into matches (show_id, key, sort, sides, announced_at) values
      ($1, 'm1', 0, $2::jsonb, now() + interval '1 second'),
      ($1, 'm2', 1, $3::jsonb, now() + interval '1 second')`,
      [show, JSON.stringify([side('Drew McIntyre'), side('Cody Rhodes')]), JSON.stringify([side('Rhea Ripley'), side('IYO SKY')])]);
    await new Promise((r) => setTimeout(r, 1100));

    // re-saving (with a changed winner, in a different spelling) keeps the original booking time
    await book(a, [
      { a: [' cody  rhodes '], b: ['Drew McIntyre'], winner: 'b' },
      { a: ['Rhea Ripley'], b: ['IYO SKY'], winner: 'b' },
      { a: ['Nobody'], b: ['Someone'], winner: null },
    ]);
    expect((await sql('select card -> 0 ->> $2 as t from bookings where user_id = $1', [a, 'at'])).rows[0].t).toBe(firstAt);
    // b only books after the announcement: on the card, but no points
    await book(b, [{ a: ['Rhea Ripley'], b: ['IYO SKY'], winner: 'b' }]);

    // the same matchup twice, an empty side, a third side value: refused
    expect(await errorOf(book(a, [{ a: ['X'], b: ['Y'] }, { a: ['y'], b: ['x'] }]))).toMatch(/invalid_booking/);
    expect(await errorOf(book(a, [{ a: [], b: ['Y'] }]))).toMatch(/invalid_booking/);
    expect(await errorOf(book(a, [{ a: ['X'], b: ['Y'], winner: 'c' }]))).toMatch(/invalid_booking/);
    // others' bookings stay hidden until the event locks
    expect((await as(b, () => sql('select count(*)::int n from bookings where show_id = $1', [show]))).rows[0].n).toBe(1);
    expect((await as(b, () => sql('select count(*)::int n from booking_points($1)', [show]))).rows[0].n).toBe(1);
    expect(await errorOf(as(a, () => sql(`update bookings set card = '[]' where user_id = $1`, [a])))).toMatch(/permission denied/);

    // results: Drew wins m1, Rhea... no, IYO SKY wins m2
    for (const [key, label] of [['m1', 'Drew McIntyre'], ['m2', 'IYO SKY']]) {
      const qid = (await sql(`insert into questions (show_id, key, match_key, kind, prompt) values ($1, $2, $3, 'winner', 'who wins?') returning id`, [show, `${key}:winner`, key])).rows[0].id;
      const ids = (await sql(`insert into options (question_id, key, label, points) values ($1, 'x', $2, 10), ($1, 'y', 'Other', 10) returning id`, [qid, label])).rows.map((r) => r.id);
      await sql(`update questions set status = 'settled', correct_option_ids = $2 where id = $1`, [qid, [ids[0]]]);
    }
    await sql(`update shows set starts_at = now() - interval '1 hour', status = 'published' where id = $1`, [show]);
    expect(await errorOf(book(a, []))).toMatch(/booking_closed/);

    const pts = (await as(b, () => sql('select user_id, idx, match_key, on_card, early, winner_right, points from booking_points($1) order by user_id = $2 desc, idx', [show, a]))).rows;
    expect(pts).toEqual([
      { user_id: a, idx: 0, match_key: 'm1', on_card: true, early: true, winner_right: true, points: 5 },
      { user_id: a, idx: 1, match_key: 'm2', on_card: true, early: true, winner_right: true, points: 5 },
      { user_id: a, idx: 2, match_key: null, on_card: false, early: false, winner_right: false, points: 0 },
      { user_id: b, idx: 0, match_key: 'm2', on_card: true, early: false, winner_right: false, points: 0 },
    ]);
    const table = (await as(b, () => sql('select user_id, points, on_card, winners, booked from booking_table($1)', [show]))).rows;
    expect(table).toEqual([{ user_id: a, points: 10, on_card: 2, winners: 2, booked: 3 }, { user_id: b, points: 0, on_card: 0, winners: 0, booked: 1 }]);
  });

  it('only premium live events can be booked', async () => {
    const a = await user('bk3');
    const raw = (await sql(`insert into shows (kind, title, starts_at, ends_at, status) values ('raw', 'Raw', now() + interval '1 day', now() + interval '1 day 2 hours', 'published') returning id`)).rows[0].id;
    expect(await errorOf(as(a, () => sql('select save_booking($1, $2::jsonb)', [raw, '[]'])))).toMatch(/not_bookable/);
  });
});

describe('announcements', () => {
  it('a match whose wrestlers change is announced again', async () => {
    const show = (await sql(`insert into shows (kind, title, starts_at, ends_at, status) values ('ple', 'Change Test', now() + interval '3 days', now() + interval '3 days 5 hours', 'draft') returning id`)).rows[0].id;
    const id = (await sql(`insert into matches (show_id, key, sides, announced_at) values ($1, 'm', $2::jsonb, now() - interval '1 day') returning id`, [show, JSON.stringify([side('A'), side('B')])])).rows[0].id;
    await sql(`update matches set sort = 3 where id = $1`, [id]);
    expect((await sql(`select announced_at < now() - interval '1 hour' old from matches where id = $1`, [id])).rows[0].old).toBe(true);
    await sql(`update matches set sides = $2::jsonb where id = $1`, [id, JSON.stringify([side('A'), side('C')])]);
    expect((await sql(`select announced_at < now() - interval '1 hour' old from matches where id = $1`, [id])).rows[0].old).toBe(false);
  });
});
