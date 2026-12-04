/**
 * Weekly battles: you against one friend for a week (Monday to Sunday, UTC), most points wins,
 * and your record against each friend builds up. Pure; see __tests__/battles.test.ts.
 */
export interface Battle { week: string; user_a: string; user_b: string; started_by: string }
export interface Record3 { wins: number; losses: number; draws: number }
export interface BattleNow { week: string; opponent: string; me: number; them: number; startedByMe: boolean }
export interface BattleResult { week: string; opponent: string; me: number; them: number; outcome: 'won' | 'lost' | 'drew' }

const DAY = 86_400_000;

/** The Monday (UTC) of the week something happened in, as "2026-11-30". `shiftHours` moves late-night US shows back a day. */
export function weekOf(iso: string, shiftHours = 0): string {
  const t = Date.parse(iso) - shiftHours * 3_600_000;
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * DAY).toISOString().slice(0, 10);
}

/** When this week's battle ends (next Monday 00:00 UTC). */
export const weekEnds = (week: string) => new Date(Date.parse(`${week}T00:00:00Z`) + 7 * DAY);

export const opponentIn = (b: Pick<Battle, 'user_a' | 'user_b'>, me: string) => (b.user_a === me ? b.user_b : b.user_a);

export function battleBoard(
  battles: Battle[],
  me: string,
  /** points someone scored in a week */
  points: (user: string, week: string) => number,
  thisWeek: string,
): { current: BattleNow | null; last: BattleResult | null; records: Map<string, Record3> } {
  const mine = battles.filter((b) => b.user_a === me || b.user_b === me).sort((x, y) => x.week.localeCompare(y.week));
  const records = new Map<string, Record3>();
  let last: BattleResult | null = null;
  for (const b of mine) {
    if (b.week >= thisWeek) continue;
    const opp = opponentIn(b, me);
    const [a, t] = [points(me, b.week), points(opp, b.week)];
    const r = records.get(opp) ?? { wins: 0, losses: 0, draws: 0 };
    const outcome = a > t ? 'won' : a < t ? 'lost' : 'drew';
    if (outcome === 'won') r.wins++; else if (outcome === 'lost') r.losses++; else r.draws++;
    records.set(opp, r);
    last = { week: b.week, opponent: opp, me: a, them: t, outcome };
  }
  const now = mine.find((b) => b.week === thisWeek);
  const current = now ? { week: thisWeek, opponent: opponentIn(now, me), me: points(me, thisWeek), them: points(opponentIn(now, me), thisWeek), startedByMe: now.started_by === me } : null;
  return { current, last, records };
}
