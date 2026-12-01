/**
 * The entrance — clean and centred: the title belt fades in, its tick draws itself (your picks,
 * booked), a gold shine runs across the plate, one ring pulses out like the bell, and the name
 * settles in underneath. About a second and a half, once per visit. Tap to skip; skipped for
 * people who've asked their device to reduce motion.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { c, font } from '@/theme/tokens';

let playedThisVisit = false;
let finished = false;
const waiting = new Set<() => void>();
/** Run something once the entrance is over (straight away if it already is). */
export function afterEntrance(fn: () => void): () => void {
  if (finished) { fn(); return () => {}; }
  waiting.add(fn);
  return () => { waiting.delete(fn); };
}
function markFinished() {
  finished = true;
  waiting.forEach((f) => f());
  waiting.clear();
}
const native = Platform.OS !== 'web';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const TICK = 340; // length of the tick stroke

export function Entrance({ onDone }: { onDone?: () => void }) {
  const [show, setShow] = useState(!playedThisVisit);
  const belt = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const title = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!show) { markFinished(); onDone?.(); return; }
    playedThisVisit = true;
    let cancelled = false;
    const finish = () => { markFinished(); if (!cancelled) { setShow(false); onDone?.(); } };
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (cancelled) return;
      if (reduce) return finish();
      Animated.sequence([
        Animated.timing(belt, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
        Animated.timing(tick, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
        Animated.parallel([
          Animated.timing(ring, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
          Animated.timing(shine, { toValue: 1, duration: 560, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
          Animated.timing(title, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
        ]),
        Animated.delay(380),
        Animated.timing(out, { toValue: 0, duration: 300, useNativeDriver: native }),
      ]).start(finish);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!show) return null;
  const skip = () => { out.stopAnimation(); markFinished(); setShow(false); onDone?.(); };
  const W = 190;
  return (
    <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 1000, backgroundColor: c.bg, opacity: out }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Skip intro" onPress={skip} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {/* the bell: one ring pulsing out from the belt */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', width: 180, height: 180, borderRadius: 90, borderWidth: 2, borderColor: c.gold,
            opacity: ring.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.7, 0] }),
            transform: [{ translateY: -24 }, { scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.55, 2.1] }) }],
          }}
        />
        <Animated.View style={{ opacity: belt, transform: [{ scale: belt.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
          <Svg width={W} height={W / 1.9} viewBox="14 250 996 524">
            <Defs>
              <ClipPath id="plate"><Path d="M318 268 H706 L846 512 L706 756 H318 L178 512 Z" /></ClipPath>
              <LinearGradient id="gleam" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.75" />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect x="20" y="430" width="984" height="164" rx="40" fill={c.primary} />
            <Path d="M70 470 H160 L186 512 L160 554 H70 L44 512 Z" fill={c.gold} />
            <Path d="M864 470 H954 L980 512 L954 554 H864 L838 512 Z" fill={c.gold} />
            <Path d="M318 268 H706 L846 512 L706 756 H318 L178 512 Z" fill={c.gold} stroke={c.bg} strokeWidth="20" strokeLinejoin="round" />
            <Path d="M344 312 H680 L796 512 L680 712 H344 L228 512 Z" fill="none" stroke={c.bg} strokeOpacity="0.28" strokeWidth="10" strokeLinejoin="round" />
            {/* the gold shine sweeping across the plate */}
            <G clipPath="url(#plate)">
              <AnimatedRect y="250" width="160" height="524" fill="url(#gleam)" transform="skewX(-18)"
                x={shine.interpolate({ inputRange: [0, 1], outputRange: [200, 1000] }) as unknown as number} />
            </G>
            {/* the tick draws itself: picks, booked */}
            <AnimatedPath d="M400 520 L478 598 L632 432" fill="none" stroke={c.bg} strokeWidth="66" strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray={`${TICK} ${TICK}`} strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [TICK, 0] }) as unknown as number} />
          </Svg>
        </Animated.View>
        <Animated.View style={{ marginTop: 22, alignItems: 'center', opacity: title, transform: [{ translateY: title.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 40, letterSpacing: 3, color: c.text }}>
            BOOKED <Text style={{ color: c.primary }}>IT</Text>
          </Text>
          <Animated.View style={{ marginTop: 8, width: 120, height: 2, backgroundColor: c.gold, transform: [{ scaleX: title }] }} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
