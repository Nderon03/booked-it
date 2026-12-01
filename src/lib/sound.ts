/**
 * Arena sounds, synthesised in the browser (no audio files, nothing to license):
 *  - bell(n): the ring bell — a bright metallic "ding" (inharmonic partials, fast decay)
 *  - pop(size): the crowd reacting — filtered noise that swells and fades, bigger for rarer calls
 *  - thud(): a botch
 * Phones get a matching vibration instead (haptics). Everything respects the Sounds setting.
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

type Ctx = AudioContext;
let ctx: Ctx | null = null;
function audio(): Ctx | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const A = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!A) return null;
  if (!ctx) ctx = new A();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function ding(a: Ctx, at: number, gain = 0.22) {
  // a bell: a few inharmonic partials, each decaying at its own rate
  for (const [ratio, g, decay] of [[1, 1, 1.4], [2.76, 0.5, 0.9], [5.4, 0.25, 0.5], [8.93, 0.12, 0.3]] as const) {
    const o = a.createOscillator();
    const v = a.createGain();
    o.type = 'sine';
    o.frequency.value = 1180 * ratio;
    v.gain.setValueAtTime(0, at);
    v.gain.linearRampToValueAtTime(gain * g, at + 0.004);
    v.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(v).connect(a.destination);
    o.start(at);
    o.stop(at + decay + 0.05);
  }
}

export function bell(times = 3) {
  if (!enabled) return;
  if (Platform.OS !== 'web') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    return;
  }
  const a = audio();
  if (!a) return;
  for (let i = 0; i < times; i++) ding(a, a.currentTime + 0.02 + i * 0.32);
}

/** Crowd pop: size 0–1 (rarer answer → longer, louder roar). */
export function pop(size = 0.5) {
  if (!enabled) return;
  if (Platform.OS !== 'web') {
    Haptics.impactAsync(size > 0.6 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    return;
  }
  const a = audio();
  if (!a) return;
  const len = 0.8 + size * 1.6;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * len), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 900;
  band.Q.value = 0.6;
  const v = a.createGain();
  const t = a.currentTime;
  const peak = 0.12 + size * 0.22;
  v.gain.setValueAtTime(0.0001, t);
  v.gain.exponentialRampToValueAtTime(peak, t + 0.12);
  v.gain.exponentialRampToValueAtTime(peak * 0.6, t + len * 0.5);
  v.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(band).connect(v).connect(a.destination);
  src.start(t);
  src.stop(t + len);
}

export function thud() {
  if (!enabled) return;
  if (Platform.OS !== 'web') {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    return;
  }
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const v = a.createGain();
  const t = a.currentTime;
  o.type = 'sine';
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.35);
  v.gain.setValueAtTime(0.35, t);
  v.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  o.connect(v).connect(a.destination);
  o.start(t);
  o.stop(t + 0.45);
}
