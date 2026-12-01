/** Friends and player cards: requests, accepting, who can see what, and the card's limits. */
import { Client } from 'pg';
import { randomUUID } from 'crypto';
import { PROFILE_COLUMNS } from '../../src/lib/types';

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
const request = (me: string, them: string) => as(me, () => sql('select friend_request($1) as r', [them])).then((r) => r.rows[0].r);
const mine = (me: string) => as(me, () => sql('select user_a, user_b, requested_by, status from friendships')).then((r) => r.rows);

beforeAll(() => db.connect());
afterAll(() => db.end());

describe('friends', () => {
  it('request, then accept', async () => {
    const [a, b] = [await user('fa'), await user('fb')];
    expect(await request(a, b)).toBe('requested');
    expect(await request(a, b)).toBe('requested');
    expect((await mine(b))[0]).toMatchObject({ status: 'pending', requested_by: a });
    await as(b, () => sql('select friend_respond($1, true)', [a]));
    expect((await mine(a))[0]).toMatchObject({ status: 'accepted' });
  });
  it('asking someone who already asked you makes you friends', async () => {
    const [a, b] = [await user('fc'), await user('fd')];
    await request(a, b);
    expect(await request(b, a)).toBe('friends');
  });
  it('you cannot accept your own request', async () => {
    const [a, b] = [await user('fe'), await user('ff')];
    await request(a, b);
    await as(a, () => sql('select friend_respond($1, true)', [b]));
    expect((await mine(a))[0].status).toBe('pending');
  });
  it('decline and unfriend remove the row', async () => {
    const [a, b, c] = [await user('fg'), await user('fh'), await user('fi')];
    await request(a, b);
    await as(b, () => sql('select friend_respond($1, false)', [a]));
    expect(await mine(a)).toHaveLength(0);
    await request(a, c);
    await request(c, a);
    await as(c, () => sql('select friend_remove($1)', [a]));
    expect(await mine(a)).toHaveLength(0);
  });
  it('only the two people can see a friendship, and nobody writes the table directly', async () => {
    const [a, b, x] = [await user('fj'), await user('fk'), await user('fl')];
    await request(a, b);
    expect(await mine(x)).toHaveLength(0);
    await expect(as(x, () => sql('insert into friendships (user_a, user_b, requested_by, status) values ($1, $2, $1, $3)', [a < x ? a : x, a < x ? x : a, 'accepted']))).rejects.toThrow(/permission denied/);
    await expect(as(a, () => sql(`update friendships set status = 'accepted'`))).rejects.toThrow(/permission denied/);
  });
  it('refuses yourself and people who do not exist', async () => {
    const a = await user('fm');
    await expect(request(a, a)).rejects.toThrow(/invalid_user/);
    await expect(request(a, randomUUID())).rejects.toThrow(/invalid_user/);
  });
});

describe('player card', () => {
  it('saves your choices and showcase', async () => {
    const a = await user('ca');
    await as(a, () => sql(`update profiles set card_color = 'gold', card_emblem = 'trophy', catchphrase = 'Yes!', fav_wrestler = 'Ace Hartley', showcase = '{perfect,lock-streak}' where id = $1`, [a]));
    const { rows: [p] } = await sql('select card_color, showcase from profiles where id = $1', [a]);
    expect(p).toMatchObject({ card_color: 'gold', showcase: ['perfect', 'lock-streak'] });
  });
  it('refuses too many badges and over-long text', async () => {
    const a = await user('cb');
    await expect(as(a, () => sql(`update profiles set showcase = '{a,b,c,d}' where id = $1`, [a]))).rejects.toThrow(/profiles_card_check/);
    await expect(as(a, () => sql(`update profiles set catchphrase = $2 where id = $1`, [a, 'x'.repeat(41)]))).rejects.toThrow(/profiles_card_check/);
  });
  it('anyone can read DEEP CUT stats for a player', async () => {
    const [a, b] = [await user('cc'), await user('cd')];
    const { rows: [r] } = await as(a, () => sql('select deepcut_player_stats($1) as s', [b]));
    expect(r.s).toMatchObject({ days: 0, best_streak: 0, unique_answers: 0, weekly_wins: 0 });
  });
});

describe('push details are private', () => {
  it('nobody can read push_token or web_push, but the app\'s columns and push updates still work', async () => {
    const [a, b] = [await user('pa'), await user('pb')];
    await as(a, () => sql(`update profiles set push_token = 'ExponentPushToken[secret]', web_push = '{"endpoint":"x"}' where id = $1`, [a]));
    await expect(as(b, () => sql('select push_token from profiles where id = $1', [a]))).rejects.toThrow(/permission denied/);
    await expect(as(a, () => sql('select web_push from profiles where id = $1', [a]))).rejects.toThrow(/permission denied/);
    await expect(as(b, () => sql('select * from profiles where id = $1', [a]))).rejects.toThrow(/permission denied/);
    const { rows: [p] } = await as(a, () => sql(`select ${PROFILE_COLUMNS} from profiles where id = $1`, [a]));
    expect(p.id).toBe(a);
    const { rows: [raw] } = await sql('select push_token from profiles where id = $1', [a]);
    expect(raw.push_token).toBe('ExponentPushToken[secret]');
  });
});
