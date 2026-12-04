/**
 * Tier-up: the moment your card goes up a tier. The old frame shudders and breaks into pieces
 * that fly off, a flash, then the new frame slams on with a shockwave. The card underneath swaps
 * to the new tier at the flash (`onSwap`). With reduced motion it swaps straight away.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { TierFrame, type Tier } from './TierFrame';

const native = Platform.OS !== 'web';
const GLOW: Record<Tier, string> = {
  rookie: '#D8D3E2', bronze: '#E0995A', silver: '#E6ECF5', gold: '#F5C542', platinum: '#BDF4FF', diamond: '#CFE6FF', legend: '#FFD966',
};
/** quadrant pieces of the old frame: which corner, and where it flies */
const PIECES = [
  { qx: 0, qy: 0, dx: -1, dy: -0.7, r: -28 },
  { qx: 1, qy: 0, dx: 1, dy: -0.8, r: 24 },
  { qx: 0, qy: 1, dx: -0.9, dy: 1, r: 18 },
  { qx: 1, qy: 1, dx: 1, dy: 0.9, r: -22 },
];
/** small metal shards: angle (deg) and distance (share of width) */
const SHARDS = [12, 48, 85, 130, 165, 200, 238, 275, 310, 345].map((a, i) => ({ a, d: 0.45 + (i % 3) * 0.12, s: 5 + (i % 4) * 2, spin: i % 2 ? 300 : -260 }));

export function TierUp({ from, to, width: w, height: h, radius, onSwap, delay = 700 }: {
  from: Tier; to: Tier; width: number; height: number; radius: number; onSwap: () => void; delay?: number;
}) {
  const [phase, setPhase] = useState<'old' | 'new' | 'done'>('old');
  const shake = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const slam = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const swap = useRef(onSwap);
  swap.current = onSwap;

  useEffect(() => {
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    AccessibilityInfo.isReduceMotionEnabled?.().then((r) => r).catch(() => false).then((reduced) => {
      if (!live) return;
      if (reduced) { swap.current(); setPhase('done'); return; }
      const t = (ms: number, f: () => void) => timers.push(setTimeout(() => live && f(), ms));
      // 1. shudder, faster and harder
      Animated.sequence([
        Animated.delay(delay),
        ...[2, -2, 3, -3, 4, -4, 5, -5, 0].map((v, i) => Animated.timing(shake, { toValue: v, duration: 70 - i * 4, useNativeDriver: native })),
      ]).start();
      const crack = delay + 560;
      // 2. it breaks: pieces fly, a flash, the card swaps under it
      t(crack, () => {
        Animated.timing(burst, { toValue: 1, duration: 750, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
        Animated.sequence([
          Animated.timing(flash, { toValue: 1, duration: 110, useNativeDriver: native }),
          Animated.timing(flash, { toValue: 0, duration: 420, useNativeDriver: native }),
        ]).start();
      });
      t(crack + 90, () => swap.current());
      // 3. the new one slams on, with a shockwave as it lands
      t(crack + 320, () => {
        setPhase('new');
        Animated.spring(slam, { toValue: 1, friction: 5, tension: 140, useNativeDriver: native }).start();
      });
      t(crack + 470, () => {
        Animated.timing(wave, { toValue: 1, duration: 750, easing: Easing.out(Easing.quad), useNativeDriver: native }).start(() => live && setPhase('done'));
      });
    });
    return () => { live = false; timers.forEach(clearTimeout); };
  }, [delay, shake, burst, flash, slam, wave]);

  const hw = w / 2, hh = h / 2;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      {phase === 'old' ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: shake }] }]}>
          {PIECES.map((p, i) => (
            <Animated.View
              key={i}
              style={{
                position: 'absolute', left: p.qx * hw, top: p.qy * hh, width: hw, height: hh, overflow: 'hidden',
                opacity: burst.interpolate({ inputRange: [0, 0.15, 1], outputRange: [1, 1, 0] }),
                transform: [
                  { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx * w * 0.45] }) },
                  { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy * h * 0.5 + h * 0.12] }) },
                  { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.r}deg`] }) },
                ],
              }}
            >
              <View style={{ position: 'absolute', left: -p.qx * hw, top: -p.qy * hh, width: w, height: h }}>
                <TierFrame tier={from} layer="over" width={w} height={h} radius={radius} still />
              </View>
            </Animated.View>
          ))}
          {SHARDS.map((s, i) => {
            const rad = (s.a * Math.PI) / 180;
            return (
              <Animated.View
                key={`s${i}`}
                style={{
                  position: 'absolute', left: hw + Math.cos(rad) * hw * 0.9 - s.s / 2, top: hh + Math.sin(rad) * hh * 0.9 - s.s / 2,
                  width: s.s, height: s.s * 1.6, backgroundColor: GLOW[from],
                  opacity: burst.interpolate({ inputRange: [0, 0.05, 0.8, 1], outputRange: [0, 1, 0.8, 0] }),
                  transform: [
                    { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(rad) * w * s.d] }) },
                    { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * w * s.d + h * 0.15] }) },
                    { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${s.spin}deg`] }) },
                  ],
                }}
              />
            );
          })}
        </Animated.View>
      ) : null}
      {phase !== 'old' ? (
        <Animated.View
          style={[StyleSheet.absoluteFill, {
            opacity: slam.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
            transform: [{ scale: slam.interpolate({ inputRange: [0, 1], outputRange: [1.28, 1] }) }],
          }]}
        >
          <TierFrame tier={to} layer="over" width={w} height={h} radius={radius} />
        </Animated.View>
      ) : null}
      {/* the shockwave as it lands */}
      <Animated.View
        style={{
          position: 'absolute', left: 0, top: 0, width: w, height: h, borderRadius: radius, borderWidth: 3, borderColor: GLOW[to],
          opacity: wave.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.9, 0] }),
          transform: [{ scaleX: wave.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) }, { scaleY: wave.interpolate({ inputRange: [0, 1], outputRange: [1, 1.24] }) }],
        }}
      />
      {/* the flash */}
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, borderRadius: radius, backgroundColor: '#FFFFFF', opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, 0.85] }) }} />
    </View>
  );
}
