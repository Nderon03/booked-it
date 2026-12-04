/**
 * The frame your level earns: drawn round the whole card, and every tier is its own design, a clear
 * step up from the one below. Earned, never picked.
 *
 *  Rookie        (levels 1-2)  a fine silver hairline. Clean.
 *  Bronze        (3-4)         a brushed copper frame, corner brackets and rivets.
 *  Silver        (5-6)         polished chrome: a double frame, riveted corners and a mirror glint.
 *  Gold          (7-8)         black-and-gold foil: art-deco fans in each corner, a double frame and
 *                              studs on every edge. A shine sweeps across the card. Animated.
 *  Platinum      (9)           an engraved ice lattice, jewels on the corners and edges that twinkle
 *                              in turn, and a cool glow breathing round the inside. Animated.
 *  Diamond       (10)          diamond-cut facets in the corners, a rainbow edge, glints that flash
 *                              round the card and a prism sweep. Animated.
 *  Hall of Fame  (Legend seasons beyond 10)  royal purple and gold: a crown on the top edge, laurels,
 *                              a drifting aurora and gold embers rising. The peak.
 *
 * Two layers: `under` (texture, drawn above the background and below your art and name) and `over`
 * (the frame and anything that moves round the edge, never across your name).
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

const native = Platform.OS !== 'web';

export type Tier = 'rookie' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legend';
export const TIER_NAME: Record<Tier, string> = {
  rookie: 'Rookie', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum', diamond: 'Diamond', legend: 'Hall of Fame',
};
/** the level each frame arrives at (Hall of Fame: your first Legend season beyond the top level) */
export const TIER_FROM: [Tier, number][] = [['bronze', 3], ['silver', 5], ['gold', 7], ['platinum', 9], ['diamond', 10]];

export function tierFor(level: number, legendLaps = 0): Tier {
  if (legendLaps > 0) return 'legend';
  if (level >= 10) return 'diamond';
  if (level >= 9) return 'platinum';
  if (level >= 7) return 'gold';
  if (level >= 5) return 'silver';
  if (level >= 3) return 'bronze';
  return 'rookie';
}

/** The frame that arrives at exactly this level, if one does. */
export const frameAt = (level: number): Tier | null => TIER_FROM.find(([, at]) => at === level)?.[0] ?? null;

/** metal stops: light, mid, dark */
const METAL: Record<Tier, [string, string, string]> = {
  rookie: ['#FFFFFF', '#B9B4C4', '#6A6478'],
  bronze: ['#FFD2A6', '#C9803F', '#5A2E0E'],
  silver: ['#FFFFFF', '#C6CFDC', '#58606E'],
  gold: ['#FFF3C2', '#E8B53A', '#6B4505'],
  platinum: ['#F4FEFF', '#A9DDE8', '#4B6F7C'],
  diamond: ['#FFFFFF', '#CFE6FF', '#6F8BB8'],
  legend: ['#FFF1B0', '#F5C542', '#7A4F05'],
};
const RAINBOW = ['#FF6EC7', '#FDE68A', '#86EFAC', '#67E8F9', '#A78BFA', '#FF6EC7'];

function useReduced() {
  const [r, setR] = useState(false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (on) setR(!!v); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return r;
}

/** a looping 0 → 1 clock (with an optional pause), or a still value when motion is off */
function useLoop(ms: number, run: boolean, pause = 0, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) { v.setValue(0.5); return; }
    const a = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      Animated.delay(pause),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native }),
    ]));
    a.start();
    return () => a.stop();
  }, [run, ms, pause, delay, v]);
  return v;
}

export interface TierFrameProps { tier: Tier; width: number; height: number; radius: number; layer: 'under' | 'over'; still?: boolean }

export function TierFrame(props: TierFrameProps) {
  return props.layer === 'under' ? <Under {...props} /> : <Over {...props} />;
}

// ── under: texture ────────────────────────────────────────────────────────────────────────────
function Under({ tier, width: w, height: h, still }: TierFrameProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useReduced();
  const run = !reduced && !still;
  const drift = useLoop(9000, run && tier === 'legend');
  const breathe = useLoop(2600, run && tier === 'platinum');
  if (tier === 'rookie' || tier === 'bronze') return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <Pattern id={`lat${id}`} width={14} height={14} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <Path d="M0 0 H14 M0 0 V14" stroke="#FFFFFF" strokeWidth={0.6} />
          </Pattern>
          <Pattern id={`brush${id}`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(-20)">
            <Line x1={0} y1={0} x2={6} y2={0} stroke="#FFFFFF" strokeWidth={0.5} />
          </Pattern>
          <RadialGradient id={`vig${id}`} cx="50%" cy="50%" r="75%">
            <Stop offset="0.6" stopColor="#000000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.45} />
          </RadialGradient>
        </Defs>
        {tier === 'silver' ? <Rect width={w} height={h} fill={`url(#brush${id})`} opacity={0.08} /> : null}
        {tier === 'gold' ? <Rect width={w} height={h} fill={`url(#vig${id})`} /> : null}
        {tier === 'platinum' ? <Rect width={w} height={h} fill={`url(#lat${id})`} opacity={0.1} /> : null}
        {tier === 'diamond' ? <Facets w={w} h={h} /> : null}
        {tier === 'legend' ? <Rect width={w} height={h} fill={`url(#vig${id})`} /> : null}
      </Svg>
      {tier === 'platinum' ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: breathe.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 0.55, 0.15] }) }]}>
          <Svg width={w} height={h}>
            <Defs>
              <RadialGradient id={`ice${id}`} cx="50%" cy="50%" r="70%">
                <Stop offset="0.55" stopColor="#BDF4FF" stopOpacity={0} />
                <Stop offset="1" stopColor="#BDF4FF" stopOpacity={0.35} />
              </RadialGradient>
            </Defs>
            <Rect width={w} height={h} fill={`url(#ice${id})`} />
          </Svg>
        </Animated.View>
      ) : null}
      {tier === 'legend' ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: 0.55, transform: [{ translateX: drift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-w * 0.12, w * 0.12, -w * 0.12] }) }] }]}>
          <Svg width={w} height={h}>
            <Defs>
              <RadialGradient id={`au1${id}`} cx="25%" cy="20%" r="45%"><Stop offset="0" stopColor="#A855F7" stopOpacity={0.55} /><Stop offset="1" stopColor="#A855F7" stopOpacity={0} /></RadialGradient>
              <RadialGradient id={`au2${id}`} cx="80%" cy="85%" r="45%"><Stop offset="0" stopColor="#2DD4BF" stopOpacity={0.35} /><Stop offset="1" stopColor="#2DD4BF" stopOpacity={0} /></RadialGradient>
            </Defs>
            <Rect width={w} height={h} fill={`url(#au1${id})`} />
            <Rect width={w} height={h} fill={`url(#au2${id})`} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Diamond: cut facets in each corner, catching the light. */
function Facets({ w, h }: { w: number; h: number }) {
  const s = Math.min(w, h) * 0.34;
  const corner = (x: number, y: number, fx: number, fy: number, k: string) => (
    <G key={k} opacity={0.22}>
      <Path d={`M${x} ${y} L${x + fx * s} ${y} L${x + fx * s * 0.45} ${y + fy * s * 0.45} Z`} fill="#FFFFFF" />
      <Path d={`M${x} ${y} L${x} ${y + fy * s} L${x + fx * s * 0.45} ${y + fy * s * 0.45} Z`} fill="#9CC9FF" />
      <Path d={`M${x + fx * s} ${y} L${x + fx * s * 0.45} ${y + fy * s * 0.45} L${x + fx * s * 0.7} ${y + fy * s * 0.75} Z`} fill="#E0F2FE" />
      <Path d={`M${x} ${y + fy * s} L${x + fx * s * 0.45} ${y + fy * s * 0.45} L${x + fx * s * 0.75} ${y + fy * s * 0.7} Z`} fill="#C4B5FD" />
    </G>
  );
  return <G>{[corner(0, 0, 1, 1, 'a'), corner(w, 0, -1, 1, 'b'), corner(0, h, 1, -1, 'c'), corner(w, h, -1, -1, 'd')]}</G>;
}

// ── over: the frame itself ────────────────────────────────────────────────────────────────────
function Over({ tier, width: w, height: h, radius: r, still }: TierFrameProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useReduced();
  const run = !reduced && !still;
  const [m1, m2, m3] = METAL[tier];
  const sweep = useLoop(1800, run && (tier === 'gold' || tier === 'diamond' || tier === 'legend'), tier === 'gold' ? 3200 : 2200);
  const fw = { rookie: 1.5, bronze: 3, silver: 3.5, gold: 4, platinum: 4, diamond: 4, legend: 5 }[tier];

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* a shine across the card */}
      {tier === 'gold' || tier === 'diamond' || tier === 'legend' ? (
        <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: r }]}>
          <Animated.View style={{ position: 'absolute', top: -h * 0.5, bottom: -h * 0.5, width: w * 0.22, transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.4, w * 1.2] }) }, { rotate: '18deg' }] }}>
            <Svg width={w * 0.22} height={h * 2}>
              <Defs>
                <LinearGradient id={`sw${id}`} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                  <Stop offset="0.5" stopColor={tier === 'diamond' ? '#E0F2FE' : '#FFF6D0'} stopOpacity={tier === 'diamond' ? 0.32 : 0.22} />
                  <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width={w * 0.22} height={h * 2} fill={`url(#sw${id})`} />
            </Svg>
          </Animated.View>
        </Animated.View>
      ) : null}

      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`m${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={m1} />
            <Stop offset="0.3" stopColor={m2} />
            <Stop offset="0.5" stopColor={m3} />
            <Stop offset="0.7" stopColor={m2} />
            <Stop offset="1" stopColor={m1} />
          </LinearGradient>
          <LinearGradient id={`rb${id}`} x1="0" y1="0" x2="1" y2="1">
            {RAINBOW.map((c, i) => <Stop key={i} offset={`${i / (RAINBOW.length - 1)}`} stopColor={c} />)}
          </LinearGradient>
          <RadialGradient id={`gem${id}`} cx="35%" cy="35%" r="65%">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.45" stopColor={tier === 'legend' ? '#C084FC' : tier === 'platinum' ? '#7DD3FC' : '#F0ABFC'} />
            <Stop offset="1" stopColor={tier === 'legend' ? '#4C1D95' : '#1E3A8A'} />
          </RadialGradient>
        </Defs>
        {/* the frame */}
        <Rect x={fw / 2} y={fw / 2} width={w - fw} height={h - fw} rx={r - fw / 2} fill="none" stroke={tier === 'diamond' ? `url(#rb${id})` : tier === 'rookie' ? 'rgba(255,255,255,0.22)' : `url(#m${id})`} strokeWidth={fw} />
        {tier === 'diamond' ? <Rect x={fw + 1} y={fw + 1} width={w - fw * 2 - 2} height={h - fw * 2 - 2} rx={r - fw} fill="none" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1} /> : null}
        {/* a second, finer frame inside */}
        {tier === 'silver' || tier === 'gold' || tier === 'platinum' || tier === 'legend' ? (
          <Rect x={fw + 4} y={fw + 4} width={w - (fw + 4) * 2} height={h - (fw + 4) * 2} rx={Math.max(2, r - fw - 4)} fill="none" stroke={`url(#m${id})`} strokeWidth={tier === 'legend' ? 1.5 : 1} opacity={0.85} />
        ) : null}
        {tier === 'bronze' ? <Brackets w={w} h={h} inset={fw + 5} len={Math.min(w, h) * 0.16} stroke={`url(#m${id})`} rivet={m2} /> : null}
        {tier === 'silver' ? <Rivets w={w} h={h} inset={fw + 4} m={[m1, m2, m3]} /> : null}
        {tier === 'gold' || tier === 'legend' ? <Fans w={w} h={h} inset={fw + 4} stroke={`url(#m${id})`} size={Math.min(w, h) * (tier === 'legend' ? 0.2 : 0.17)} /> : null}
        {tier === 'gold' || tier === 'legend' ? <EdgeStuds w={w} h={h} inset={fw / 2} fill={`url(#m${id})`} /> : null}
        {tier === 'legend' ? <Laurels w={w} h={h} inset={fw + 8} /> : null}
        {tier === 'legend' ? <Crown x={w / 2} y={fw + Math.min(26, w * 0.07) * 0.4} size={Math.min(26, w * 0.07)} fill={`url(#m${id})`} gem={`url(#gem${id})`} /> : null}
      </Svg>

      {tier === 'platinum' || tier === 'legend' ? <Jewels w={w} h={h} inset={fw / 2} run={run} id={id} tier={tier} /> : null}
      {tier === 'diamond' || tier === 'legend' ? <Glints w={w} h={h} run={run} colour={tier === 'legend' ? '#FFE9A8' : '#FFFFFF'} /> : null}
      {tier === 'legend' ? <Embers w={w} h={h} run={run} /> : null}
    </View>
  );
}

function Brackets({ w, h, inset: i, len: l, stroke, rivet }: { w: number; h: number; inset: number; len: number; stroke: string; rivet: string }) {
  const d = [
    `M${i} ${i + l} L${i} ${i} L${i + l} ${i}`,
    `M${w - i - l} ${i} L${w - i} ${i} L${w - i} ${i + l}`,
    `M${i} ${h - i - l} L${i} ${h - i} L${i + l} ${h - i}`,
    `M${w - i - l} ${h - i} L${w - i} ${h - i} L${w - i} ${h - i - l}`,
  ];
  return (
    <G>
      {d.map((p, k) => <Path key={k} d={p} stroke={stroke} strokeWidth={2.5} fill="none" strokeLinecap="square" />)}
      {[[i + 5, i + 5], [w - i - 5, i + 5], [i + 5, h - i - 5], [w - i - 5, h - i - 5]].map(([x, y], k) => <Circle key={k} cx={x} cy={y} r={1.8} fill={rivet} />)}
    </G>
  );
}

function Rivets({ w, h, inset: i, m }: { w: number; h: number; inset: number; m: [string, string, string] }) {
  const pts = [[i + 7, i + 7], [w - i - 7, i + 7], [i + 7, h - i - 7], [w - i - 7, h - i - 7]];
  return (
    <G>
      {pts.map(([x, y], k) => (
        <G key={k}>
          <Circle cx={x} cy={y} r={3.4} fill={m[2]} />
          <Circle cx={x} cy={y} r={2.6} fill={m[1]} />
          <Circle cx={x - 0.9} cy={y - 0.9} r={1} fill={m[0]} />
        </G>
      ))}
      {/* a mirror glint on the top-left */}
      <Path d={`M${i + 18} ${i} L${i + 60} ${i} L${i} ${i + 60} L${i} ${i + 18} Z`} fill="#FFFFFF" opacity={0.08} />
    </G>
  );
}

/** Art-deco fans: rays and rings spreading from each corner. */
function Fans({ w, h, inset: i, stroke, size: s }: { w: number; h: number; inset: number; stroke: string; size: number }) {
  const fan = (x: number, y: number, fx: number, fy: number, k: string) => (
    <G key={k}>
      {[0.45, 0.7, 1].map((t) => (
        <Path key={t} d={`M${x + fx * s * t} ${y} A${s * t} ${s * t} 0 0 ${fx * fy > 0 ? 1 : 0} ${x} ${y + fy * s * t}`} stroke={stroke} strokeWidth={t === 1 ? 1.6 : 1} fill="none" opacity={t === 1 ? 1 : 0.7} />
      ))}
      {[15, 45, 75].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return <Line key={deg} x1={x} y1={y} x2={x + fx * Math.cos(a) * s * 0.7} y2={y + fy * Math.sin(a) * s * 0.7} stroke={stroke} strokeWidth={1} opacity={0.8} />;
      })}
    </G>
  );
  return <G>{[fan(i, i, 1, 1, 'a'), fan(w - i, i, -1, 1, 'b'), fan(i, h - i, 1, -1, 'c'), fan(w - i, h - i, -1, -1, 'd')]}</G>;
}

/** Studs on the middle of each long edge. */
function EdgeStuds({ w, h, inset: i, fill }: { w: number; h: number; inset: number; fill: string }) {
  const dia = (x: number, y: number, k: string) => <Path key={k} d={`M${x} ${y - 4} L${x + 4} ${y} L${x} ${y + 4} L${x - 4} ${y} Z`} fill={fill} />;
  return <G>{[dia(w * 0.3, h - i, 'b1'), dia(w * 0.7, h - i, 'b2'), dia(i, h / 2, 'l'), dia(w - i, h / 2, 'r')]}</G>;
}

function Laurels({ w, h, inset: i }: { w: number; h: number; inset: number }) {
  const sprig = (x: number, dir: 1 | -1, k: string) => (
    <G key={k} opacity={0.9}>
      {[0, 1, 2, 3, 4].map((n) => {
        const cx = x + dir * n * 7;
        const cy = h - i - 4 - n * 3.2;
        return <Path key={n} d={`M${cx} ${cy} q${dir * 4} -6 ${dir * 9} -4 q${dir * -3} 5 ${dir * -9} 4 Z`} fill="#F5C542" />;
      })}
    </G>
  );
  return <G>{[sprig(i + 4, 1, 'l'), sprig(w - i - 4, -1, 'r')]}</G>;
}

function Crown({ x, y, size: s, fill, gem }: { x: number; y: number; size: number; fill: string; gem: string }) {
  const top = y - s * 0.35;
  return (
    <G>
      <Path d={`M${x - s / 2} ${top + s * 0.7} L${x - s / 2} ${top + s * 0.2} L${x - s / 4} ${top + s * 0.45} L${x} ${top} L${x + s / 4} ${top + s * 0.45} L${x + s / 2} ${top + s * 0.2} L${x + s / 2} ${top + s * 0.7} Z`} fill={fill} stroke="#3B0764" strokeWidth={0.8} />
      <Circle cx={x} cy={top + s * 0.5} r={s * 0.11} fill={gem} />
    </G>
  );
}

/** Platinum / Hall of Fame: jewels set in the frame that catch the light one after another. */
function Jewels({ w, h, inset: i, run, id, tier }: { w: number; h: number; inset: number; run: boolean; id: string; tier: 'platinum' | 'legend' }) {
  const pts = useMemo(() => [[i + 2, i + 2], [w / 2, h - i], [w - i - 2, i + 2], [w - i - 2, h - i - 2], [i + 2, h - i - 2], ...(tier === 'platinum' ? [[w / 2, i]] : [])], [w, h, i, tier]);
  const vals = useRef(pts.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!run) { vals.forEach((v) => v.setValue(0.6)); return; }
    const a = Animated.loop(Animated.sequence([
      Animated.stagger(260, vals.map((v) => Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: native }),
        Animated.timing(v, { toValue: 0, duration: 520, useNativeDriver: native }),
      ]))),
      Animated.delay(1400),
    ]));
    a.start();
    return () => a.stop();
  }, [run, vals]);
  const s = 6;
  return (
    <>
      {pts.map(([x, y], k) => (
        <View key={k} style={{ position: 'absolute', left: x - s * 1.5, top: y - s * 1.5, width: s * 3, height: s * 3 }}>
          <Svg width={s * 3} height={s * 3}>
            <Defs>
              <RadialGradient id={`j${id}${k}`} cx="35%" cy="35%" r="65%">
                <Stop offset="0" stopColor="#FFFFFF" />
                <Stop offset="0.45" stopColor={tier === 'legend' ? '#C084FC' : '#7DD3FC'} />
                <Stop offset="1" stopColor={tier === 'legend' ? '#4C1D95' : '#0E4A6B'} />
              </RadialGradient>
            </Defs>
            <Path d={`M${s * 1.5} ${s * 0.6} L${s * 2.4} ${s * 1.5} L${s * 1.5} ${s * 2.4} L${s * 0.6} ${s * 1.5} Z`} fill={`url(#j${id}${k})`} stroke="#FFFFFF" strokeWidth={0.6} />
          </Svg>
          <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', opacity: vals[k], transform: [{ scale: vals[k].interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.3] }) }] }]}>
            <Spark size={s * 3} colour="#FFFFFF" />
          </Animated.View>
        </View>
      ))}
    </>
  );
}

function Spark({ size: s, colour }: { size: number; colour: string }) {
  const c = s / 2;
  return (
    <Svg width={s} height={s}>
      <Path d={`M${c} 0 Q${c * 1.08} ${c * 0.92} ${s} ${c} Q${c * 1.08} ${c * 1.08} ${c} ${s} Q${c * 0.92} ${c * 1.08} 0 ${c} Q${c * 0.92} ${c * 0.92} ${c} 0 Z`} fill={colour} />
    </Svg>
  );
}

/** Diamond / Hall of Fame: four-point glints flashing round the edge, one after another. */
const GLINTS: [number, number, number][] = [[3, 6, 16], [94, 4, 18], [97, 50, 13], [2, 56, 13], [60, 2, 12], [28, 96, 14], [78, 95, 15]];
function Glints({ w, h, run, colour }: { w: number; h: number; run: boolean; colour: string }) {
  const vals = useRef(GLINTS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!run) return;
    const loops = vals.map((v, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 380),
      Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 620, easing: Easing.in(Easing.quad), useNativeDriver: native }),
      Animated.delay(1700 - i * 120),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [run, vals]);
  if (!run) return null;
  return (
    <>
      {GLINTS.map(([x, y, s], i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: (x / 100) * w - s / 2, top: (y / 100) * h - s / 2, opacity: vals[i], transform: [{ scale: vals[i] }, { rotate: '15deg' }] }}>
          <Spark size={s} colour={colour} />
        </Animated.View>
      ))}
    </>
  );
}

/** Hall of Fame: gold embers drifting up from the bottom edge. */
const EMBERS: [number, number, number, number][] = [[6, 3, 4200, 0], [18, 2, 5100, 900], [31, 3, 3800, 2100], [45, 2, 4600, 400], [62, 3, 5400, 1600], [74, 2, 4000, 2800], [86, 3, 4800, 700], [95, 2, 3600, 1900]];
function Embers({ w, h, run }: { w: number; h: number; run: boolean }) {
  const vals = useRef(EMBERS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!run) return;
    const loops = vals.map((v, i) => Animated.loop(Animated.sequence([
      Animated.delay(EMBERS[i][3]),
      Animated.timing(v, { toValue: 1, duration: EMBERS[i][2], easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native }),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [run, vals]);
  if (!run) return null;
  return (
    <>
      {EMBERS.map(([x, s], i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', left: (x / 100) * w, bottom: 4, width: s, height: s, borderRadius: s, backgroundColor: '#FFD66B',
            shadowColor: '#FFB020', shadowOpacity: 0.9, shadowRadius: 4,
            opacity: vals[i].interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.7, 0] }),
            transform: [{ translateY: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0, -h * 0.55] }) }, { translateX: vals[i].interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 6, -4] }) }],
          }}
        />
      ))}
    </>
  );
}
