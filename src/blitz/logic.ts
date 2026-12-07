/** BLITZ: the pure bits (clock, who won). Same file in all three apps. */
import type { BlitzPlayer, BlitzView } from './api';

/** Seconds left on your clock, from the server's start time (corrected for the phone's clock). */
export function secondsLeft(v: Pick<BlitzView, 'started_at' | 'seconds'>, now: number, skewMs = 0): number {
  if (!v.started_at) return v.seconds;
  const end = Date.parse(v.started_at) + v.seconds * 1000;
  return Math.max(0, Math.ceil((end - (now + skewMs)) / 1000));
}

/** server time minus phone time, from a reply's server_now and when it arrived */
export const clockSkew = (serverNow: string, receivedAt: number) => Date.parse(serverNow) - receivedAt;

export type Outcome = { state: 'waiting'; them: BlitzPlayer | null } | { state: 'win' | 'lose' | 'draw'; me: number; them: number; name: string };

/** Once both have played: who won and by how much. */
export function outcome(players: BlitzPlayer[]): Outcome {
  const me = players.find((p) => p.me);
  const them = players.find((p) => !p.me) ?? null;
  if (!me || !them || me.state !== 'done' || them.state !== 'done' || me.score == null || them.score == null) return { state: 'waiting', them };
  return { state: me.score > them.score ? 'win' : me.score < them.score ? 'lose' : 'draw', me: me.score, them: them.score, name: them.name };
}

export function outcomeLine(o: Outcome): string {
  if (o.state === 'waiting') return o.them ? (o.them.state === 'playing' ? `${o.them.name} is playing now…` : `Waiting for ${o.them.name} to play.`) : 'Waiting for a friend to take you on.';
  if (o.state === 'draw') return `A draw, ${o.me}–${o.them}.`;
  return o.state === 'win' ? `You beat ${o.name} ${o.me}–${o.them}.` : `${o.name} beat you ${o.them}–${o.me}.`;
}
