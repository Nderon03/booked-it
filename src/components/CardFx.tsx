/**
 * The player card's extras: arena patterns, animated effects, and the mask and title-belt art.
 * SVG for drawing, Animated for movement (phones and the web alike). Effects sit still when the
 * phone asks for reduced motion.
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Pattern as SvgPattern, Polygon, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { Look } from '@/lib/cosmetics';
import { EVENT_TIER_COLOR } from '@/lib/events';

const native = Platform.OS !== 'web';
const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');
/** the same "random" numbers every render, so nothing jumps */
const rand = (i: number, salt = 1) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub?.remove?.();
  }, []);
  return reduced;
}

const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  }).join(' ');

// ── Patterns ────────────────────────────────────────────────────────────────────────────────
export function CardPattern({ look, width, height }: { look: Look; width: number; height: number }) {
  const id = useSvgId();
  const acc = look.color.accent;
  const b = look.color.colors[1];
  const k = look.pattern.key;
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Defs>
        <SvgPattern id={`cage${id}`} width={16} height={16} patternUnits="userSpaceOnUse">
          <Path d="M0 8 L8 0 L16 8 L8 16 Z" stroke="#D8DCE4" strokeWidth={1.2} fill="none" opacity={0.28} />
        </SvgPattern>
        <LinearGradient id={`beam${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.32} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id={`fire${id}`} x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor="#FFD27A" stopOpacity={0.85} />
          <Stop offset="0.5" stopColor="#FF6A2B" stopOpacity={0.6} />
          <Stop offset="1" stopColor="#E5483F" stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id={`floor${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={acc} stopOpacity={0} />
          <Stop offset="1" stopColor={acc} stopOpacity={0.45} />
        </LinearGradient>
      </Defs>

      {k === 'ropes' ? (
        <>
          {[0.3, 0.45, 0.6].map((y) => <Rect key={y} x={0} y={height * y} width={width} height={3} fill={acc} opacity={0.08} />)}
          <Polygon points={`${width * 0.62},0 ${width * 0.7},0 ${width * 0.4},${height} ${width * 0.32},${height}`} fill={acc} opacity={0.1} />
        </>
      ) : null}

      {k === 'canvas' ? (
        // looking down at the ring: the mat's centre circle and the apron edge
        <G opacity={0.22}>
          <Circle cx={width * 0.72} cy={height * 0.5} r={height * 0.42} stroke={acc} strokeWidth={3} fill="none" />
          <Circle cx={width * 0.72} cy={height * 0.5} r={height * 0.3} stroke={acc} strokeWidth={1.5} fill="none" />
          <Rect x={6} y={6} width={width - 12} height={height - 12} rx={6} stroke={acc} strokeWidth={2} fill="none" />
          {[[6, 6], [width - 6, 6], [6, height - 6], [width - 6, height - 6]].map(([x, y]) => <Rect key={`${x}${y}`} x={x - 5} y={y - 5} width={10} height={10} fill={acc} />)}
        </G>
      ) : null}

      {k === 'spotlight'
        ? [0.15, 0.5, 0.85].map((x, i) => (
            <Polygon key={x} points={`${width * x - 6},0 ${width * x + 6},0 ${width * (x + (i - 1) * 0.12) + width * 0.16},${height} ${width * (x + (i - 1) * 0.12) - width * 0.16},${height}`} fill={`url(#beam${id})`} />
          ))
        : null}

      {k === 'cage' ? (
        <>
          <Rect x={0} y={0} width={width} height={height} fill={`url(#cage${id})`} />
          {[0.25, 0.5, 0.75].map((x) => <Rect key={x} x={width * x - 2} y={0} width={4} height={height} fill="#D8DCE4" opacity={0.18} />)}
        </>
      ) : null}

      {k === 'stars'
        ? Array.from({ length: 16 }, (_, i) => <Polygon key={i} points={star(width * rand(i, 21), height * rand(i, 22), 3 + rand(i, 23) * 6)} fill={acc} opacity={0.12 + rand(i, 24) * 0.25} />)
        : null}

      {k === 'flames'
        ? Array.from({ length: 9 }, (_, i) => {
            const x = (i / 8) * width;
            const h = height * (0.3 + rand(i, 31) * 0.3);
            const w = width * 0.16;
            return <Path key={i} d={`M${x - w / 2} ${height} C${x - w / 2} ${height - h * 0.5} ${x} ${height - h * 0.6} ${x - w * 0.1} ${height - h} C${x + w * 0.4} ${height - h * 0.6} ${x + w / 2} ${height - h * 0.4} ${x + w / 2} ${height} Z`} fill={`url(#fire${id})`} opacity={0.75} />;
          })
        : null}

      {k === 'tron' ? (
        // the entrance stage: a glowing floor grid running away to a horizon
        <G>
          <Rect x={0} y={height * 0.55} width={width} height={height * 0.45} fill={`url(#floor${id})`} />
          {Array.from({ length: 11 }, (_, i) => {
            const t = i / 10;
            return <Path key={`v${i}`} d={`M${width / 2 + (t - 0.5) * width * 0.25} ${height * 0.55} L${width / 2 + (t - 0.5) * width * 2.2} ${height}`} stroke={acc} strokeWidth={1} opacity={0.35} />;
          })}
          {[0.6, 0.67, 0.76, 0.88].map((y) => <Rect key={y} x={0} y={height * y} width={width} height={1} fill={acc} opacity={0.35} />)}
          <Rect x={0} y={height * 0.55} width={width} height={1.5} fill={acc} opacity={0.6} />
        </G>
      ) : null}

      {k === 'crowd' ? (
        // a sold-out arena: rows of heads and a few phone lights
        <G>
          {Array.from({ length: 4 }, (_, row) =>
            Array.from({ length: 18 }, (_, i) => {
              const x = (i + (row % 2) * 0.5) * (width / 17);
              const y = height - 6 - row * 13;
              return <Ellipse key={`${row}-${i}`} cx={x} cy={y} rx={6.5} ry={7.5} fill="#000" opacity={0.28 - row * 0.04} />;
            }),
          )}
          {Array.from({ length: 10 }, (_, i) => <Circle key={i} cx={width * rand(i, 41)} cy={height - 10 - rand(i, 42) * 40} r={1.6} fill="#FFFFFF" opacity={0.7} />)}
        </G>
      ) : null}

      {k === 'ple' ? <PleArena width={width} height={height} tier={look.eventTier} /> : null}

      {/* a soft shade at the bottom so text always reads */}
      <Rect x={0} y={height * 0.6} width={width} height={height * 0.4} fill={b} opacity={0.15} />
    </Svg>
  );
}

/** The PLE arena: a giant screen, lighting rigs and the entrance ramp, lit in your tier's colour. */
function PleArena({ width, height, tier }: { width: number; height: number; tier: number }) {
  const col = EVENT_TIER_COLOR[Math.max(1, tier)];
  const t = Math.max(1, tier);
  const sw = width * 0.42;
  const sx = width * 0.53;
  return (
    <G>
      {/* the screen */}
      <Rect x={sx} y={height * 0.1} width={sw} height={height * 0.42} rx={6} fill="#000" opacity={0.35} stroke={col} strokeWidth={2} />
      <Rect x={sx + 6} y={height * 0.1 + 6} width={sw - 12} height={height * 0.42 - 12} rx={3} fill={col} opacity={0.12 + t * 0.04} />
      <Polygon points={star(sx + sw / 2, height * 0.31, height * 0.12)} fill={col} opacity={0.55} />
      {/* lighting rigs: more lights the better you finished */}
      {[width * 0.04, width * 0.97].map((x) => (
        <G key={x}>
          <Rect x={x - 3} y={0} width={6} height={height} fill="#000" opacity={0.25} />
          {Array.from({ length: 2 + t * 2 }, (_, i) => <Circle key={i} cx={x} cy={8 + i * ((height * 0.85) / (2 + t * 2))} r={2.6} fill={col} opacity={0.9} />)}
        </G>
      ))}
      <Rect x={0} y={height * 0.04} width={width} height={4} fill="#000" opacity={0.25} />
      {Array.from({ length: 3 + t * 2 }, (_, i) => {
        const x = width * (0.08 + (i / (2 + t * 2)) * 0.84);
        return <Polygon key={i} points={`${x - 2},${height * 0.04} ${x + 2},${height * 0.04} ${x + width * 0.06},${height} ${x - width * 0.06},${height}`} fill={col} opacity={0.05} />;
      })}
      {/* the ramp to the ring */}
      <Polygon points={`${width * 0.62},${height * 0.62} ${width * 0.86},${height * 0.62} ${width},${height} ${width * 0.48},${height}`} fill="#000" opacity={0.3} />
      <Path d={`M${width * 0.62} ${height * 0.62} L${width * 0.48} ${height} M${width * 0.86} ${height * 0.62} L${width} ${height}`} stroke={col} strokeWidth={2} opacity={0.6} />
    </G>
  );
}

// ── Effects ─────────────────────────────────────────────────────────────────────────────────
function useLoop(duration: number, delay = 0, reduced = false) {
  const v = useRef(new Animated.Value(reduced ? 0.5 : 0)).current;
  useEffect(() => {
    if (reduced) { v.setValue(0.5); return; }
    const anim = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native }),
    ]));
    anim.start();
    return () => anim.stop();
  }, [v, duration, delay, reduced]);
  return v;
}

export function Shimmer({ width, height }: { width: number; height: number }) {
  const t = useLoop(1800, 2200);
  const id = useSvgId();
  const band = width * 0.35;
  const x = t.interpolate({ inputRange: [0, 1], outputRange: [-band * 1.5, width + band] });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -height * 0.3, left: 0, width: band, height: height * 1.6, transform: [{ translateX: x }, { rotate: '18deg' }] }}>
      <Svg width={band} height={height * 1.6}>
        <Defs>
          <LinearGradient id={`sh${id}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#fff" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#fff" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={band} height={height * 1.6} fill={`url(#sh${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** a camera flash going off somewhere in the crowd */
function Flash({ i, width, height }: { i: number; width: number; height: number }) {
  const t = useLoop(900, rand(i, 51) * 2600);
  const opacity = t.interpolate({ inputRange: [0, 0.08, 0.25, 1], outputRange: [0, 1, 0, 0] });
  const scale = t.interpolate({ inputRange: [0, 0.1, 0.3, 1], outputRange: [0.3, 1.2, 0.6, 0.3] });
  return (
    <Animated.View style={{ position: 'absolute', left: width * rand(i, 52) - 8, top: height * (0.5 + rand(i, 53) * 0.45) - 8, width: 16, height: 16, borderRadius: 8, backgroundColor: '#FFFFFF', opacity, transform: [{ scale }], shadowColor: '#fff', shadowOpacity: 1, shadowRadius: 8 }} />
  );
}

/** a spotlight beam swinging across the card */
function Sweep({ width, height }: { width: number; height: number }) {
  const id = useSvgId();
  const t = useLoop(3600);
  const rotate = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-35deg', '35deg', '-35deg'] });
  const beamW = width * 0.5;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: width / 2 - beamW / 2, top: -height * 0.15, width: beamW, height: height * 1.4, transform: [{ translateY: -height * 0.55 }, { rotate }, { translateY: height * 0.55 }] }}>
      <Svg width={beamW} height={height * 1.4}>
        <Defs>
          <LinearGradient id={`sw${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFF6D8" stopOpacity={0.45} />
            <Stop offset="1" stopColor="#FFF6D8" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Polygon points={`${beamW / 2 - 5},0 ${beamW / 2 + 5},0 ${beamW},${height * 1.4} 0,${height * 1.4}`} fill={`url(#sw${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** pyro: sparks shooting up from the bottom corners */
function Spark({ i, width, height }: { i: number; width: number; height: number }) {
  const t = useLoop(700 + rand(i) * 500, rand(i, 61) * 1400);
  const left = i % 2 === 0;
  const sx = left ? width * 0.08 : width * 0.92;
  const x = t.interpolate({ inputRange: [0, 1], outputRange: [sx, sx + (left ? 1 : -1) * width * (0.02 + rand(i, 62) * 0.12)] });
  const y = t.interpolate({ inputRange: [0, 1], outputRange: [height, height * (0.1 + rand(i, 63) * 0.4)] });
  const opacity = t.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.9, 0] });
  return <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: 4, height: 4, borderRadius: 2, backgroundColor: rand(i, 64) > 0.5 ? '#FFD27A' : '#FFFFFF', opacity, transform: [{ translateX: x }, { translateY: y }] }} />;
}

const CONFETTI = ['#E5483F', '#F2C14E', '#4D86F7', '#4CC38A', '#FF5FA8', '#FFFFFF'];
function Confetti({ i, width, height }: { i: number; width: number; height: number }) {
  const t = useLoop(1800 + rand(i) * 1400, rand(i, 71) * 2000);
  const y = t.interpolate({ inputRange: [0, 1], outputRange: [-12, height + 12] });
  const drift = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, (rand(i, 72) - 0.5) * 30, 0] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 * (rand(i, 73) > 0.5 ? 1 : -1)}deg`] });
  return <Animated.View style={{ position: 'absolute', left: width * rand(i, 74), top: 0, width: 5, height: 8, backgroundColor: CONFETTI[i % CONFETTI.length], opacity: 0.85, transform: [{ translateY: y }, { translateX: drift }, { rotate }] }} />;
}

const FIREWORK = ['#F2C14E', '#E5483F', '#4D86F7', '#A88BFA', '#4CC38A'];
/** a firework: a ring of dots bursting out and fading */
export function Burst({ i, width, height }: { i: number; width: number; height: number }) {
  const t = useLoop(1400, i * 700 + rand(i, 81) * 600);
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] });
  const opacity = t.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 0.8, 0] });
  const size = height * (0.45 + rand(i, 82) * 0.25);
  const col = FIREWORK[i % FIREWORK.length];
  return (
    <Animated.View style={{ position: 'absolute', left: width * (0.15 + rand(i, 83) * 0.7) - size / 2, top: height * (0.1 + rand(i, 84) * 0.35) - size / 2, width: size, height: size, opacity, transform: [{ scale }] }}>
      {Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2;
        return <View key={k} style={{ position: 'absolute', left: size / 2 + Math.cos(a) * size * 0.45 - 2, top: size / 2 + Math.sin(a) * size * 0.45 - 2, width: 4, height: 4, borderRadius: 2, backgroundColor: col }} />;
      })}
    </Animated.View>
  );
}

/** golden pyro: four fountains of gold shooting up across the stage */
function Fountain({ i, width, height }: { i: number; width: number; height: number }) {
  const t = useLoop(650 + rand(i) * 400, rand(i, 91) * 900);
  const col = i % 4;
  const sx = width * (0.14 + col * 0.24) + (rand(i, 92) - 0.5) * 10;
  const x = t.interpolate({ inputRange: [0, 1], outputRange: [sx, sx + (rand(i, 93) - 0.5) * 26] });
  const y = t.interpolate({ inputRange: [0, 1], outputRange: [height, height * (0.15 + rand(i, 94) * 0.35)] });
  const opacity = t.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 0.9, 0] });
  return <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: 3, height: 7, borderRadius: 2, backgroundColor: rand(i, 95) > 0.35 ? '#F2C14E' : '#FFF6D8', opacity, transform: [{ translateX: x }, { translateY: y }] }} />;
}

export function CardEffect({ look, width, height }: { look: Look; width: number; height: number }) {
  const reduced = useReducedMotion();
  const k = look.effect.key;
  const items = useMemo(() => Array.from({ length: k === 'confetti' ? 22 : k === 'pyro' ? 16 : k === 'gold_pyro' ? 36 : k === 'fireworks' ? 3 : 7 }, (_, i) => i), [k]);
  if (k === 'none' || reduced) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' }}>
      {k === 'shimmer' ? <Shimmer width={width} height={height} /> : null}
      {k === 'sweep' ? <Sweep width={width} height={height} /> : null}
      {k === 'flashes' ? items.map((i) => <Flash key={i} i={i} width={width} height={height} />) : null}
      {k === 'pyro' ? items.map((i) => <Spark key={i} i={i} width={width} height={height} />) : null}
      {k === 'confetti' ? items.map((i) => <Confetti key={i} i={i} width={width} height={height} />) : null}
      {k === 'fireworks' ? items.map((i) => <Burst key={i} i={i} width={width} height={height} />) : null}
      {k === 'gold_pyro' ? items.map((i) => <Fountain key={i} i={i} width={width} height={height} />) : null}
    </View>
  );
}

// ── Art: the mask and the title belt ────────────────────────────────────────────────────────
/** A luchador mask in your colours, your emblem's colour on the trim. */
export function Mask({ look, size }: { look: Look; size: number }) {
  const id = useSvgId();
  const [a, b] = look.color.colors;
  const acc = look.color.accent;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Mask in your colours">
      <Defs>
        <LinearGradient id={`m${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></LinearGradient>
      </Defs>
      <Path d="M50 4 C76 4 90 24 90 50 C90 76 72 96 50 96 C28 96 10 76 10 50 C10 24 24 4 50 4 Z" fill={`url(#m${id})`} stroke={acc} strokeWidth={2.5} />
      {/* the centre stripe and the flames over the eyes */}
      <Path d="M50 4 L56 30 L50 46 L44 30 Z" fill={acc} />
      <Path d="M18 40 C26 24 40 26 46 38 C38 34 28 36 22 44 Z" fill={acc} />
      <Path d="M82 40 C74 24 60 26 54 38 C62 34 72 36 78 44 Z" fill={acc} />
      {/* eyes and mouth */}
      <Path d="M24 48 C30 40 42 42 45 50 C40 56 30 56 24 48 Z" fill="#0C0C10" stroke={acc} strokeWidth={2} />
      <Path d="M76 48 C70 40 58 42 55 50 C60 56 70 56 76 48 Z" fill="#0C0C10" stroke={acc} strokeWidth={2} />
      <Ellipse cx={50} cy={76} rx={11} ry={6} fill="#0C0C10" stroke={acc} strokeWidth={2} />
      {/* laces */}
      <Path d="M44 92 L56 92" stroke={acc} strokeWidth={2} />
    </Svg>
  );
}

/** A championship belt: gold centre plate with your initials, side plates, strap in your colour. */
export function Belt({ look, label, width }: { look: Look; label: string; width: number }) {
  const id = useSvgId();
  const strap = look.color.colors[0] === '#2A2B33' ? '#141418' : look.color.colors[1];
  const height = width * 0.42;
  return (
    <Svg width={width} height={height} viewBox="0 0 240 100" accessibilityLabel="Your title belt">
      <Defs>
        <LinearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFE9A8" />
          <Stop offset="0.45" stopColor="#F2C14E" />
          <Stop offset="1" stopColor="#9A6A10" />
        </LinearGradient>
        <RadialGradient id={`gem${id}`} cx="40%" cy="35%" r="70%">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="1" stopColor={look.color.colors[0]} />
        </RadialGradient>
      </Defs>
      {/* strap */}
      <Rect x={0} y={34} width={240} height={32} rx={10} fill={strap} />
      <Rect x={0} y={37} width={240} height={2} fill="#FFFFFF" opacity={0.15} />
      <Rect x={0} y={61} width={240} height={2} fill="#FFFFFF" opacity={0.15} />
      {/* side plates */}
      {[28, 212].map((cx) => (
        <G key={cx}>
          <Rect x={cx - 18} y={30} width={36} height={40} rx={8} fill={`url(#g${id})`} stroke="#7A5208" strokeWidth={1.5} />
          <Polygon points={star(cx, 50, 9)} fill="#7A5208" opacity={0.7} />
        </G>
      ))}
      {/* centre plate */}
      <Path d="M80 8 L160 8 L182 30 L182 70 L160 92 L80 92 L58 70 L58 30 Z" fill={`url(#g${id})`} stroke="#7A5208" strokeWidth={2} />
      <Path d="M86 16 L154 16 L172 33 L172 67 L154 84 L86 84 L68 67 L68 33 Z" fill="none" stroke="#7A5208" strokeWidth={1.2} opacity={0.7} />
      <Circle cx={120} cy={24} r={6} fill={`url(#gem${id})`} stroke="#7A5208" strokeWidth={1} />
      <Rect x={84} y={40} width={72} height={26} rx={3} fill="#7A5208" opacity={0.25} />
      <SvgText x={120} y={60} fontSize={22} fontWeight="bold" fill="#5A3A04" textAnchor="middle">{label}</SvgText>
      <SvgText x={120} y={80} fontSize={8} fontWeight="bold" fill="#5A3A04" textAnchor="middle" letterSpacing={2}>CHAMPION</SvgText>
    </Svg>
  );
}
