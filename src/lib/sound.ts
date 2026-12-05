/**
 * Booked It's sounds (built on the shared kit in sfx.ts), short and clean:
 *  - tick(): choosing a pick
 *  - lock(): locking your surest pick (a click-clack up)
 *  - bell(n): the ring bell when you confirm your picks
 *  - pop(size): DEEP CUT right answer: the table breaks (a sharp crack and a thud), then a chime
 *    that grows with how rare the answer was
 *  - thud(): DEEP CUT wrong answer (the botch): a soft thump and a short "aww"
 *  - reveal(): your results are in
 * Phones get a matching vibration instead. Everything respects the Sounds setting.
 */
import { bonk, burst, buzz, chime, ding, tone } from './sfx';

export { setSoundsOn, soundsOn, tick } from './sfx';

export function bell(times = 3) {
  buzz('good');
  for (let i = 0; i < times; i++) ding(0.02 + i * 0.28, 1180, 0.18, 1.1);
}

export function lock() {
  buzz('medium');
  tone(0, { f: 660, dur: 0.06, gain: 0.14, type: 'triangle' });
  tone(0.06, { f: 990, dur: 0.14, gain: 0.14, type: 'triangle' });
  burst(0, { dur: 0.02, gain: 0.08, f: 3000, filter: 'highpass' });
}

/** The table breaking: a sharp crack, the wood giving way, and a deep thud. */
function tableBreak() {
  burst(0, { dur: 0.04, gain: 0.5, f: 2200, filter: 'highpass' });
  burst(0.005, { dur: 0.16, gain: 0.22, f: 650, to: 300, q: 1.2 });
  tone(0, { f: 120, to: 45, dur: 0.32, gain: 0.45 });
}

/** DEEP CUT right answer: size 0–1, rarer → bigger. */
export function pop(size = 0.5) {
  buzz(size > 0.6 ? 'heavy' : 'medium');
  tableBreak();
  chime(size, 0.12);
}

/** DEEP CUT wrong answer. */
export function thud() {
  buzz('bad');
  tone(0, { f: 110, to: 55, dur: 0.22, gain: 0.3 });
  bonk(0.08);
}

export function reveal() {
  buzz('good');
  chime(0.6);
}
