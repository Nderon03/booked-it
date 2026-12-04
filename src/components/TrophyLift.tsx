/**
 * The trophy lift: when you top a week, the trophy rises out of the dark, gets hoisted twice
 * (with a wobble, like it's heavy), light rays turn behind it and confetti comes down.
 * Shown once per win; "Lift it again" replays it. With reduced motion it's just there.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { font } from '@/theme/tokens';

const native = Platform.OS !== 'web';
const CONFETTI = 46;
const rand = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export function TrophyLift({ trophy, title, sub, kicker = 'WINNER', cta = 'Get in', colors, onClose }: {
  /** the trophy art, about 200 wide */
  trophy: React.ReactNode;
  title: string;
  sub: string;
  kicker?: string;
  cta?: string;
  /** confetti and glow colours, the first is the glow */
  colors: string[];
  onClose: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const rise = useRef(new Animated.Value(0)).current;
  const hoist = useRef(new Animated.Value(0)).current;
  const fall = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const [reduced, setReduced] = useState(false);
  const [run, setRun] = useState(0);

  const play = useCallback((still: boolean) => {
    [rise, hoist, fall, text].forEach((v) => v.setValue(still ? 1 : 0));
    if (still) { hoist.setValue(0); return; }
    Animated.sequence([
      Animated.delay(250),
      Animated.spring(rise, { toValue: 1, friction: 7, tension: 26, useNativeDriver: native }),
      Animated.timing(hoist, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(hoist, { toValue: 0, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: native }),
      Animated.timing(hoist, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.spring(hoist, { toValue: 0, friction: 4, useNativeDriver: native }),
    ]).start();
    Animated.sequence([Animated.delay(1100), Animated.timing(fall, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: native })]).start();
    Animated.sequence([Animated.delay(900), Animated.spring(text, { toValue: 1, friction: 6, useNativeDriver: native })]).start();
  }, [rise, hoist, fall, text]);

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((r) => r).catch(() => false).then((r) => {
      if (!live) return;
      setReduced(!!r);
      play(!!r);
      if (!r) Animated.loop(Animated.timing(spin, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: native })).start();
    });
    return () => { live = false; };
  }, [run, play, spin]);

  const glow = colors[0];
  const ray = Math.max(W, H) * 1.1;
  const pieces = Array.from({ length: CONFETTI }, (_, i) => ({
    x: rand(i, 1) * W, w: 6 + rand(i, 2) * 6, h: 10 + rand(i, 3) * 8, color: colors[i % colors.length],
    delay: rand(i, 4) * 0.35, drift: (rand(i, 5) - 0.5) * 120, turn: (rand(i, 6) > 0.5 ? 1 : -1) * (360 + rand(i, 7) * 540),
  }));

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(4,2,8,0.94)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }} accessibilityViewIsModal>
        {/* turning light rays and a spotlight */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', width: ray, height: ray, left: (W - ray) / 2, top: H * 0.4 - ray / 2, opacity: rise.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }), transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
          <Svg width={ray} height={ray} viewBox="-100 -100 200 200">
            <Defs>
              <RadialGradient id="tlr" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={glow} stopOpacity={0.9} />
                <Stop offset="1" stopColor={glow} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <G>
              {Array.from({ length: 12 }, (_, i) => <Path key={i} d="M0 0 L-7 -100 L7 -100 Z" fill="url(#tlr)" transform={`rotate(${i * 30})`} />)}
            </G>
          </Svg>
        </Animated.View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
          <Svg width={W} height={H}>
            <Defs>
              <RadialGradient id="tls" cx="50%" cy="40%" r="45%">
                <Stop offset="0" stopColor={glow} stopOpacity={0.28} />
                <Stop offset="1" stopColor={glow} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={W} height={H} fill="url(#tls)" />
          </Svg>
        </View>

        <Animated.Text style={{ fontFamily: font.bodySemi, fontSize: 13, letterSpacing: 4, color: glow, marginBottom: 10, opacity: text, transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] }}>{kicker}</Animated.Text>

        {/* the lift */}
        <Animated.View style={{
          transform: [
            { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [H * 0.55, 0] }) },
            { translateY: hoist.interpolate({ inputRange: [0, 1], outputRange: [0, -34] }) },
            { rotate: hoist.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '-4deg', '3deg'] }) },
            { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) },
          ],
        }}>
          {trophy}
        </Animated.View>

        <Animated.View style={{ alignItems: 'center', paddingHorizontal: 24, marginTop: 18, gap: 6, opacity: text, transform: [{ scale: text.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 32, color: '#FFFFFF', textAlign: 'center' }} accessibilityRole="header">{title}</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: 'rgba(255,255,255,0.75)', textAlign: 'center' }}>{sub}</Text>
        </Animated.View>

        <Animated.View style={{ flexDirection: 'row', gap: 10, marginTop: 26, opacity: text }}>
          {!reduced ? (
            <Pressable onPress={() => setRun((n) => n + 1)} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: '#FFFFFF' }}>Lift it again</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: 22, paddingVertical: 12, borderRadius: 999, backgroundColor: glow, opacity: pressed ? 0.8 : 1 })}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: '#14031C' }}>{cta}</Text>
          </Pressable>
        </Animated.View>

        {/* confetti */}
        {!reduced ? pieces.map((p, i) => (
          <Animated.View key={`${run}-${i}`} pointerEvents="none" style={{
            position: 'absolute', left: p.x, top: -30, width: p.w, height: p.h, borderRadius: 1.5, backgroundColor: p.color,
            opacity: fall.interpolate({ inputRange: [0, p.delay, p.delay + 0.02, 0.92, 1], outputRange: [0, 0, 1, 1, 0] }),
            transform: [
              { translateY: fall.interpolate({ inputRange: [0, p.delay, 1], outputRange: [0, 0, H + 60] }) },
              { translateX: fall.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
              { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.turn}deg`] }) },
            ],
          }} />
        )) : null}
      </View>
    </Modal>
  );
}
