/**
 * Short, clean game sounds, synthesised in the browser (no audio files, nothing to license).
 * Every sound is a few tones or a very short, shaped burst of noise through a filter, mixed
 * through one gentle compressor so nothing clips. Nothing plays until you've tapped something
 * (browsers insist), and never while Sounds is off. Phones get a matching vibration instead.
 * The same file is in Booked It and League of My Own (keep them in step: src/lib/sfx.ts).
 */
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'sounds-on';
let enabled = true;
AsyncStorage.getItem(KEY).then((v) => { if (v === '0') enabled = false; }).catch(() => {});
export const soundsOn = () => enabled;
export async function setSoundsOn(on: boolean) {
  enabled = on;
  await AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => {});
}

export const native = Platform.OS !== 'web';
export type Buzz = 'tap' | 'light' | 'medium' | 'heavy' | 'good' | 'bad';
/** Phones: a vibration that matches the sound. */
export function buzz(kind: Buzz) {
  if (!enabled || !native) return;
  const H = Haptics;
  const p =
    kind === 'tap' ? H.selectionAsync()
    : kind === 'good' ? H.notificationAsync(H.NotificationFeedbackType.Success)
    : kind === 'bad' ? H.notificationAsync(H.NotificationFeedbackType.Error)
    : H.impactAsync(kind === 'heavy' ? H.ImpactFeedbackStyle.Heavy : kind === 'medium' ? H.ImpactFeedbackStyle.Medium : H.ImpactFeedbackStyle.Light);
  p.catch(() => {});
}

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
/** The browser's audio, ready to play (null on phones, with Sounds off, or where there's none). */
export function audio(): { a: AudioContext; out: AudioNode } | null {
  if (!enabled || native || typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const A = w.AudioContext ?? w.webkitAudioContext;
  if (!A) return null;
  if (!ctx) {
    ctx = new A();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    const master = ctx.createGain();
    master.gain.value = 0.9;
    comp.connect(master).connect(ctx.destination);
    out = comp;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return { a: ctx, out: out! };
}

/** One tone: a quick attack, then a smooth fade. `to` slides the pitch (a thud, a bonk). */
export function tone(at: number, o: { f: number; to?: number; dur: number; gain: number; type?: OscillatorType; attack?: number }) {
  const s = audio();
  if (!s) return;
  const { a } = s;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + (o.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g).connect(s.out);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

let noiseBuf: AudioBuffer | null = null;
/** A very short, filtered burst of noise: a crack, a swish. `to` sweeps the filter. */
export function burst(at: number, o: { dur: number; gain: number; f: number; to?: number; filter?: BiquadFilterType; q?: number }) {
  const s = audio();
  if (!s) return;
  const { a } = s;
  const t = a.currentTime + at;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 0.6), a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = o.filter ?? 'bandpass';
  f.frequency.setValueAtTime(o.f, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  f.Q.value = o.q ?? 0.8;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g).connect(s.out);
  src.start(t, Math.random() * 0.2);
  src.stop(t + o.dur + 0.02);
}

/** A bright bell-like note (a few inharmonic partials). */
export function ding(at: number, f: number, gain = 0.16, decay = 0.9) {
  for (const [r, g, d] of [[1, 1, 1], [2.76, 0.4, 0.6], [5.4, 0.15, 0.35]] as const) tone(at, { f: f * r, dur: decay * d, gain: gain * g });
}

// ── the shared kit ─────────────────────────────────────────────────────────────────────────
/** A soft tick: choosing something. */
export function tick() {
  buzz('tap');
  tone(0, { f: 1900, dur: 0.05, gain: 0.09, type: 'triangle' });
  tone(0, { f: 3800, dur: 0.025, gain: 0.03 });
}

/** A satisfying chime that grows with the moment (size 0–1): two notes up to five, and a sparkle. */
export function chime(size = 0.5, at = 0) {
  const notes = [784, 988, 1175, 1568, 1976]; // G B D G B
  const n = 2 + Math.round(Math.min(1, Math.max(0, size)) * 3);
  for (let i = 0; i < n; i++) ding(at + i * 0.065, notes[i], 0.13, 0.55 + size * 0.5);
  if (size > 0.8) for (let i = 0; i < 4; i++) tone(at + n * 0.065 + i * 0.04, { f: 2637 + i * 330, dur: 0.12, gain: 0.035 });
}

/** A short "aww": two soft notes going down. */
export function bonk(at = 0) {
  tone(at, { f: 330, to: 262, dur: 0.16, gain: 0.16, type: 'triangle' });
  tone(at + 0.15, { f: 247, to: 175, dur: 0.3, gain: 0.14, type: 'triangle' });
}
