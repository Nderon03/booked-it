/**
 * The entrance: when you open BOOKED IT, the arena goes dark, two spotlights sweep in, the belt
 * drops onto the ring and the name slams in — about a second and a half, once per visit. Tap to
 * skip; skipped entirely for people who've asked their device to reduce motion.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { BeltMark } from './Logo';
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

export function Entrance({ onDone }: { onDone?: () => void }) {
  const [show, setShow] = useState(!playedThisVisit);
  const beams = useRef(new Animated.Value(0)).current;
  const belt = useRef(new Animated.Value(0)).current;
  const title = useRef(new Animated.Value(0)).current;
  const ropes = useRef(new Animated.Value(0)).current;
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
        Animated.timing(beams, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
        Animated.parallel([
          Animated.spring(belt, { toValue: 1, friction: 5, tension: 80, useNativeDriver: native }),
          Animated.timing(ropes, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
        ]),
        Animated.timing(title, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2)), useNativeDriver: native }),
        Animated.delay(420),
        Animated.timing(out, { toValue: 0, duration: 320, useNativeDriver: native }),
      ]).start(finish);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!show) return null;
  const skip = () => { out.stopAnimation(); markFinished(); setShow(false); onDone?.(); };
  return (
    <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 1000, backgroundColor: '#050609', opacity: out }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Skip intro" onPress={skip} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {/* spotlights sweeping in from the rig */}
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: beams }}>
          <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
            <Defs>
              <LinearGradient id="introBeam" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#FFF1D6" stopOpacity="0.28" />
                <Stop offset="1" stopColor="#FFF1D6" stopOpacity="0" />
              </LinearGradient>
              <LinearGradient id="introRed" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.primary} stopOpacity="0.35" />
                <Stop offset="1" stopColor={c.primary} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Polygon points="40,0 100,0 260,560 150,560" fill="url(#introBeam)" />
            <Polygon points="300,0 360,0 250,560 140,560" fill="url(#introBeam)" />
            <Polygon points="0,0 400,0 400,260 0,260" fill="url(#introRed)" />
          </Svg>
        </Animated.View>

        <Animated.View style={{ transform: [{ translateY: belt.interpolate({ inputRange: [0, 1], outputRange: [-260, 0] }) }, { scale: belt.interpolate({ inputRange: [0, 1], outputRange: [1.4, 1] }) }] }}>
          <BeltMark size={110} />
        </Animated.View>

        <Animated.View style={{ marginTop: 18, opacity: title, transform: [{ scale: title.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) }, { skewX: '-6deg' }] }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 54, letterSpacing: 2, color: '#FFFFFF', textShadowColor: c.primary, textShadowRadius: 18 }}>
            BOOKED <Text style={{ color: c.primary }}>IT</Text>
          </Text>
        </Animated.View>

        {/* the ropes stretch across under the name */}
        <View style={{ marginTop: 14, width: 260, gap: 5 }}>
          {[c.primary, '#E9E3D6', c.primary].map((col, i) => (
            <Animated.View key={i} style={{ height: 3, borderRadius: 2, backgroundColor: col, transform: [{ scaleX: ropes }], opacity: 0.85 }} />
          ))}
        </View>
      </Pressable>
    </Animated.View>
  );
}
