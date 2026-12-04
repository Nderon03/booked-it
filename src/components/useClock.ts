/**
 * One shared animation clock for the card art. Every animated piece subscribes to the same loop
 * (about 30 frames a second), so ten cards on screen still cost one timer. Returns milliseconds
 * since the loop started, or null when the art should stay still: when it's switched off, or the
 * device asks for less motion. Art draws its "still" pose for null.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

const subs = new Set<(t: number) => void>();
let handle: ReturnType<typeof setTimeout> | number | null = null;
const t0 = Date.now();
let last = 0;
const raf: (f: () => void) => unknown = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 33);
const caf = (h: unknown) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(h as number) : clearTimeout(h as ReturnType<typeof setTimeout>));

function frame() {
  const now = Date.now();
  if (now - last >= 32) {
    last = now;
    subs.forEach((f) => f(now - t0));
  }
  handle = subs.size ? (raf(frame) as number) : null;
}

let reducedCache: boolean | null = null;
function useReduced() {
  const [r, setR] = useState(reducedCache ?? false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reducedCache = !!v; if (on) setR(!!v); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return r;
}

export function useClock(on: boolean): number | null {
  const reduced = useReduced();
  const run = on && !reduced;
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!run) return;
    subs.add(setT);
    if (handle === null) handle = raf(frame) as number;
    return () => {
      subs.delete(setT);
      if (!subs.size && handle !== null) { caf(handle); handle = null; }
    };
  }, [run]);
  return run ? t : null;
}

/** 0..1 through a loop of `period` ms, shifted by `offset` ms */
export const loop = (t: number, period: number, offset = 0) => (((t + offset) % period) + period) % period / period;
/** a smooth 0→1→0 pulse through a loop */
export const pulse = (p: number) => 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
/** a quick flash: 0 most of the time, up to 1 inside [start, start+len] of the loop */
export const blip = (p: number, start: number, len: number) => {
  const x = (p - start) / len;
  return x < 0 || x > 1 ? 0 : Math.sin(x * Math.PI);
};
