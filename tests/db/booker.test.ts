/**
 * Booker mode end to end in real Postgres: a Booker card is built for a PLE weeks ahead, players
 * pick (one early, one late), picks lock at the bell, the PLE's results come in, the Booker
 * answers are worked out and the card settles, with the early-call bonus.
 */
import { Client } from 'pg';
import { randomUUID } from 'crypto';
import { bookerAnswer, bookerQuestions, BOOKER_SOURCE, type StoryRow } from '../../supabase/functions/_shared/auto/booker';
import { settleShow } from '@game/settle.ts';
import { settleInputFromRows, settlementPayload } from '@game/fromRows.ts';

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
  } catch (e) {
    await sql('rollback');
    throw e;
  }
}
async function user(name: string) {
  const id = randomUUID();
  await sql('insert into auth.users (id, email) values ($1, $2)', [id, `${name}@example.test`]);
  return id;
}

beforeAll(() => db.connect());
afterAll(() => db.end());

const side = (n: string) => ({ label: n, names: [n] });
const story: StoryRow[] = [
  { kind: 'champion', title: 'Undisputed WWE Championship', holder: 'Sami Zayn', since: '2026-12-12', active: true },
  { kind: 'champion', title: 'Intercontinental Championship', holder: 'Chad Gable', since: '2026-12-12', active: true },
  { kind: 'mitb', title: "men's", holder: 'Penta', since: '2026-11-30', active: true },
];
const recent = [
  { starts_at: '2026-12-12', title_name: 'Undisputed WWE Championship', name: null, sides: [side('Sami Zayn'), side('Kevin Owens')] },
  { starts_at: '2026-12-12', title_name: 'Intercontinental Championship', name: null, sides: [side('Chad Gable'), side('Ethan Page')] },
  { starts_at: '2026-12-15', title_name: null, name: null, sides: [side('Cody Rhodes'), side('Zilla Fatu')] },
];

test('a Booker card from creation to scores', async () => {
  const [u1, u2] = [await user('early'), await user('late')];
  const { rows: [ple] } = await sql(`insert into shows (kind, title, starts_at, ends_at, status) values ('ple', 'Royal Rumble 2027', now() + interval '1 hour', now() + interval '5 hours', 'published') returning id, ends_at`);
  await sql(`insert into matches (show_id, key, sort, stipulation, name, sides) values ($1, 'mens-royal-rumble', 0, 'rumble', 'Men''s Royal Rumble', '[]')`, [ple.id]);
  const { rows: [card] } = await sql(
    `insert into shows (kind, title, starts_at, ends_at, opens_at, status, auto_key) values ('futures', 'Booker: Royal Rumble 2027', now() + interval '1 hour', now() + interval '5 hours', now() - interval '40 days', 'published', $1) returning id, opens_at`,
    [`booker-${ple.id}`],
  );

  const defs = bookerQuestions({ target: { title: 'Royal Rumble 2027' }, story, recent, rumbles: [{ key: 'mens-royal-rumble', name: "Men's Royal Rumble", sides: [] }] });
  expect(defs.map((d) => d.key)).toEqual(['booker:rumble:mens-royal-rumble', 'booker:holder:undisputed-wwe', 'booker:holder:intercontinental', 'booker:cashin:penta']);
  for (const [i, d] of defs.entries()) {
    const { rows: [q] } = await sql(`insert into questions (show_id, key, kind, prompt, sort, lockable, early_bonus) values ($1, $2, $3, $4, $5, true, true) returning id`, [card.id, d.key, d.kind, d.prompt, i]);
    for (const [j, o] of d.options.entries()) await sql(`insert into options (question_id, key, label, points, lock_penalty, is_catch_all, sort) values ($1, $2, $3, $4, $5, $6, $7)`, [q.id, o.key, o.label, o.points, o.lockPenalty, o.isCatchAll, j]);
  }
  const { rows: qs } = await sql(`select q.id, q.key, json_agg(json_build_object('id', o.id, 'key', o.key, 'label', o.label, 'is_catch_all', o.is_catch_all)) as options from questions q join options o on o.question_id = q.id where q.show_id = $1 group by q.id`, [card.id]);
  const optId = (key: string, optKey: string) => qs.find((q) => q.key === key)!.options.find((o: { key: string }) => o.key === optKey)!.id;
  const qId = (key: string) => qs.find((q) => q.key === key)!.id;

  // both call Sami to hold on and Cody to win; u1 Locks "no cash-in", u2 says yes
  for (const u of [u1, u2]) {
    await as(u, () => sql('select submit_pick($1, $2, false)', [qId('booker:holder:undisputed-wwe'), optId('booker:holder:undisputed-wwe', 'sami-zayn')]));
    await as(u, () => sql('select submit_pick($1, $2, false)', [qId('booker:rumble:mens-royal-rumble'), optId('booker:rumble:mens-royal-rumble', 'cody-rhodes')]));
  }
  await as(u1, () => sql('select submit_pick($1, $2, true)', [qId('booker:cashin:penta'), optId('booker:cashin:penta', 'no')]));
  await as(u2, () => sql('select submit_pick($1, $2, false)', [qId('booker:cashin:penta'), optId('booker:cashin:penta', 'yes')]));
  await sql(`update picks set picked_at = now() - interval '38 days' where show_id = $1 and user_id = $2`, [card.id, u1]);
  await sql(`update picks set picked_at = now() - interval '2 hours' where show_id = $1 and user_id = $2`, [card.id, u2]);

  // the bell: the Booker card locks with the event
  await sql(`update shows set locked_early_at = now() where id in ($1, $2)`, [ple.id, card.id]);
  await expect(as(u2, () => sql('select submit_pick($1, $2, false)', [qId('booker:holder:intercontinental'), optId('booker:holder:intercontinental', 'chad-gable')]))).rejects.toThrow(/picks_locked/);

  // the event's results: Cody won the Rumble, Sami kept the title, Penta kept the briefcase
  const target = new Map([['mens-royal-rumble:winner', { status: 'settled', correctLabels: ['Cody Rhodes'] }]]);
  for (const q of qs) {
    const a = bookerAnswer(q.key, q.options.map((o: { key: string; label: string; is_catch_all: boolean }) => ({ key: o.key, label: o.label, isCatchAll: o.is_catch_all })), { story, target, targetEndsAt: ple.ends_at.toISOString(), bookerOpenedAt: card.opens_at.toISOString() });
    expect(a).not.toBeNull();
    const ids = a!.optionKeys === 'void' ? 'void' : q.options.filter((o: { key: string }) => (a!.optionKeys as string[]).includes(o.key)).map((o: { id: string }) => o.id);
    await sql(`insert into result_reports (question_id, source, answer, evidence) values ($1, $2, $3, $4)`, [q.id, BOOKER_SOURCE, JSON.stringify(ids), a!.evidence]);
  }

  const { rows: [show] } = await sql('select * from shows where id = $1', [card.id]);
  const questions = (await sql('select * from questions where show_id = $1', [card.id])).rows;
  const options = (await sql('select o.* from options o join questions q on q.id = o.question_id where q.show_id = $1', [card.id])).rows;
  const reports = (await sql('select r.* from result_reports r join questions q on q.id = r.question_id where q.show_id = $1', [card.id])).rows;
  const picks = (await sql('select * from picks where show_id = $1', [card.id])).rows;
  const out = settleShow(settleInputFromRows({ show, questions, options, reports, picks, memberships: [], mirrored: new Map(), now: new Date(Date.now() + 6 * 3600_000), force: true }));
  expect(out.blocked).toBeNull();
  expect(out.complete).toBe(true);
  const p = settlementPayload(out);
  await sql('select apply_settlement($1, $2, $3, null)', [card.id, JSON.stringify(p.questions), JSON.stringify(p.scores)]);

  const { rows: scores } = await sql('select user_id, points from scores where show_id = $1 and group_id is null', [card.id]);
  const pts = Object.fromEntries(scores.map((r) => [r.user_id, r.points]));
  // same right answers on the title and the Rumble, but u1 called them 38 days out: close to the full +50%
  // u1: Sami 20×~1.47 + Cody 25×~1.47 (a Rumble favourite) + "No" Locked (rare: half picked it) → well ahead
  expect(pts[u1]).toBeGreaterThan(pts[u2] + 30);
  // u2 picked 2 hours before the bell: almost no bonus (20 + 25 = 45, the wrong "yes" scores nothing)
  expect(pts[u2]).toBeGreaterThanOrEqual(45);
  expect(pts[u2]).toBeLessThan(48);
  const { rows: [st] } = await sql('select status from shows where id = $1', [card.id]);
  expect(st.status).toBe('settled');
});
