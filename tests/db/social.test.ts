/** Confirming picks, surprise-entrant guesses, the DEEP CUT weekly league and DEEP CUT stats. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';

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
  return id;
}
async function card(minutesToLock = 60) {
  const starts = new Date(Date.now() + minutesToLock * 60_000);
  const { rows: [s] } = await sql(`insert into shows (kind, title, starts_at, ends_at, status) values ('ple', 'Rumble', $1, $1::timestamptz + interval '4 hours', 'published') returning id`, [starts]);
  const { rows: [w] } = await sql(`insert into questions (show_id, key, kind, prompt) values ($1, 'r:winner', 'winner', 'Who wins?') returning id`, [s.id]);
  const { rows: [f] } = await sql(`insert into questions (show_id, key, kind, prompt) values ($1, 'r:first', 'first_eliminated', 'First out?') returning id`, [s.id]);
  const { rows: o } = await sql(`insert into options (question_id, key, label, points, is_catch_all) values ($1, 'jet', 'Jet Rowe', 15, false), ($1, 'surprise', 'Unannounced / surprise entrant', 40, true), ($2, 'ace', 'Ace Hartley', 15, false) returning id`, [w.id, f.id]);
  return { show: s.id as string, winner: w.id as string, first: f.id as string, jet: o[0].id as string, surprise: o[1].id as string, ace: o[2].id as string };
}
const pick = (u: string, q: string, o: string) => as(u, () => sql('select submit_pick($1, $2, false)', [q, o]));

beforeAll(async () => {
  await db.connect();
  await sql(fs.readFileSync(path.join(__dirname, '../../supabase/deepcut_bank.sql'), 'utf8'));
});
afterAll(() => db.end());

describe('confirm picks', () => {
  it('needs every question picked, then shows as confirmed to the group', async () => {
    const [u, friend] = [await user('cf'), await user('cf2')];
    const c = await card();
    await pick(u, c.winner, c.jet);
    await expect(as(u, () => sql('select confirm_picks($1)', [c.show]))).rejects.toThrow(/picks_incomplete/);
    await pick(u, c.first, c.ace);
    await as(u, () => sql('select confirm_picks($1)', [c.show]));
    const { rows: [g] } = await as(u, () => sql('select * from create_group($1)', ['Confirmers']));
    await as(friend, () => sql('select join_group($1)', [g.invite_code]));
    const { rows } = await as(friend, () => sql('select user_id, picks, confirmed from group_pick_progress($1, $2)', [g.id, c.show]));
    expect(rows.find((r) => r.user_id === u)).toMatchObject({ picks: 2, confirmed: true });
    expect(rows.find((r) => r.user_id === friend)).toMatchObject({ picks: 0, confirmed: false });
  });
  it('is refused after the lock', async () => {
    const u = await user('cf3');
    const c = await card(-1);
    await expect(as(u, () => sql('select confirm_picks($1)', [c.show]))).rejects.toThrow(/picks_locked/);
  });
});

describe('surprise entrant guess', () => {
  it('only goes on a surprise pick, and is dropped when you switch to a named wrestler', async () => {
    const u = await user('sg');
    const c = await card();
    await pick(u, c.winner, c.jet);
    await expect(as(u, () => sql('select call_surprise($1, $2)', [c.winner, 'Nick Aldis']))).rejects.toThrow(/pick_surprise_first/);
    await pick(u, c.winner, c.surprise);
    await as(u, () => sql('select call_surprise($1, $2)', [c.winner, '  Joe Hendry ']));
    const { rows: [p] } = await sql('select called_name from picks where user_id = $1 and question_id = $2', [u, c.winner]);
    expect(p.called_name).toBe('Joe Hendry');
    await pick(u, c.winner, c.jet);
    const { rows: [p2] } = await sql('select called_name from picks where user_id = $1 and question_id = $2', [u, c.winner]);
    expect(p2.called_name).toBeNull();
  });
});

describe('DEEP CUT weekly league and stats', () => {
  it('counts your best 5 days of the week; groups only see their members', async () => {
    const [a, b, outsider] = [await user('wk-a'), await user('wk-b'), await user('wk-o')];
    // fabricate a past week: 7 days, one question each, a answers right 6 times, b right twice
    const { rows: [{ d: monday }] } = await sql(`select (deepcut_today_date() - 14 - (extract(isodow from deepcut_today_date())::int - 1))::date as d`);
    const { rows: [q] } = await sql(`select id, answers[1] as ans from deepcut_questions where active limit 1`);
    for (let i = 0; i < 7; i++) {
      await sql(`insert into deepcut_days (day, slot, question_id) values ($1::date + $2::int, 1, $3) on conflict do nothing`, [monday, i, q.id]);
      await sql(`insert into deepcut_answers (user_id, day, slot, question_id, person_id, correct) values ($1, $2::date + $3::int, 1, $4, $5, true)`, [a, monday, i, q.id, q.ans]);
      if (i < 2) await sql(`insert into deepcut_answers (user_id, day, slot, question_id, person_id, correct) values ($1, $2::date + $3::int, 1, $4, $5, true)`, [b, monday, i, q.id, q.ans]);
      await sql(`insert into deepcut_answers (user_id, day, slot, question_id, person_id, correct) values ($1, $2::date + $3::int, 1, $4, null, false)`, [outsider, monday, i, q.id]);
    }
    const { rows: [w] } = await as(a, () => sql('select deepcut_week(null, $1::date) as w', [monday]));
    const mine = w.w.leaders.find((l: { me: boolean }) => l.me);
    expect(mine.days).toBe(7);
    // only the best 5 of the 7 days count: the total is exactly the 5 biggest daily scores
    const daily: number[] = [];
    for (let i = 0; i < 7; i++) {
      const { rows: [d] } = await sql(`select coalesce(sum(points), 0)::int as p from deepcut_scored($1::date + $2::int) where user_id = $3`, [monday, i, a]);
      daily.push(d.p);
    }
    expect(mine.total).toBe(daily.sort((x, y) => y - x).slice(0, 5).reduce((n, x) => n + x, 0));
    expect(w.w.me.rank).toBe(1);

    const { rows: [g] } = await as(a, () => sql('select * from create_group($1)', ['DC league']));
    await as(b, () => sql('select join_group($1)', [g.invite_code]));
    const { rows: [gw] } = await as(b, () => sql('select deepcut_week($1, $2::date) as w', [g.id, monday]));
    expect(gw.w.players).toBe(2);
    await expect(as(outsider, () => sql('select deepcut_week($1, $2::date)', [g.id, monday]))).rejects.toThrow(/not_a_member/);

    const { rows: [st] } = await as(a, () => sql('select deepcut_my_stats() as s'));
    expect(st.s.best_streak).toBeGreaterThanOrEqual(7);
    expect(st.s.weekly_wins).toBeGreaterThanOrEqual(1);
    expect(st.s.unique_answers).toBeGreaterThanOrEqual(5); // days b didn't give the same answer
    // anyone looking at a's card sees the same numbers, and b's are b's own
    for (const viewer of [a, b, outsider]) {
      const { rows: [ps] } = await as(viewer, () => sql('select deepcut_player_stats($1) as s', [a]));
      expect(ps.s).toEqual(st.s);
    }
    const { rows: [bMine] } = await as(b, () => sql('select deepcut_my_stats() as s'));
    const { rows: [bSeen] } = await as(a, () => sql('select deepcut_player_stats($1) as s', [b]));
    expect(bSeen.s).toEqual(bMine.s);
  });
});

describe('live results', () => {
  it('shows nothing before the lock, then early (1 source) and confirmed (2 sources agree)', async () => {
    const u = await user('live');
    const c = await card(60);
    await sql(`update questions set match_key = 'r' where show_id = $1`, [c.show]);
    await sql(`insert into result_reports (question_id, source, answer) values ($1, 'source:a', $2)`, [c.winner, JSON.stringify([c.jet])]);
    expect((await as(u, () => sql('select * from live_results($1)', [c.show]))).rows).toHaveLength(0); // not locked yet
    await sql(`update shows set locked_early_at = now() - interval '1 minute' where id = $1`, [c.show]);
    let { rows } = await as(u, () => sql('select * from live_results($1)', [c.show]));
    expect(rows).toEqual([{ question_id: c.winner, option_ids: [c.jet], sources: 1, confirmed: false }]);
    await sql(`insert into result_reports (question_id, source, answer) values ($1, 'source:b', $2)`, [c.winner, JSON.stringify([c.jet])]);
    ({ rows } = await as(u, () => sql('select * from live_results($1)', [c.show])));
    expect(rows[0]).toMatchObject({ sources: 2, confirmed: true });
    await expect(as(u, () => sql('select * from result_reports'))).resolves.toMatchObject({ rows: [] }); // raw reports stay private
  });

  it('confirms WWE.com on its own, and one site that has stood unchallenged for 30 minutes', async () => {
    const u = await user('live2');
    const c = await card(60);
    await sql(`update questions set match_key = 'r' where show_id = $1`, [c.show]);
    await sql(`update shows set locked_early_at = now() - interval '1 minute' where id = $1`, [c.show]);
    await sql(`insert into result_reports (question_id, source, answer, created_at) values ($1, 'source:a', $2, now() - interval '10 minutes')`, [c.winner, JSON.stringify([c.jet])]);
    let { rows } = await as(u, () => sql('select * from live_results($1)', [c.show]));
    expect(rows[0]).toMatchObject({ sources: 1, confirmed: false });
    await sql(`update result_reports set created_at = now() - interval '31 minutes' where question_id = $1`, [c.winner]);
    ({ rows } = await as(u, () => sql('select * from live_results($1)', [c.show])));
    expect(rows[0]).toMatchObject({ sources: 1, confirmed: true });
    await sql(`delete from result_reports where question_id = $1`, [c.winner]);
    await sql(`insert into result_reports (question_id, source, answer) values ($1, 'source:wwe.com', $2)`, [c.winner, JSON.stringify([c.jet])]);
    ({ rows } = await as(u, () => sql('select * from live_results($1)', [c.show])));
    expect(rows[0]).toMatchObject({ sources: 1, confirmed: true });
  });
});
