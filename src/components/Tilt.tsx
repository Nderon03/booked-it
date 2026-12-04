/**
 * Tilt: the card leans towards your finger (or mouse), and on a phone it follows the way you tilt
 * it, with a glare that slides across like light on a real card. From Gold up the foil catches a
 * rainbow too. Web only (where these apps live); with reduced motion it's a plain card.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Tier } from './TierFrame';

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const FOIL: Tier[] = ['gold', 'platinum', 'diamond', 'legend'];
/** iOS Safari asks once, on a tap, before it shares the phone's tilt */
let askedMotion = false;

export function Tilt({ width, height, radius, tier, children }: { width: number; height: number; radius: number; tier: Tier; children: React.ReactNode }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => setReduced(!!v)).catch(() => {});
  }, []);
  const x = useRef(new Animated.Value(0)).current; // -1 (left) … 1 (right)
  const y = useRef(new Animated.Value(0)).current; // -1 (top) … 1 (bottom)
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const pointer = useRef(false);
  const on = web && !reduced;

  useEffect(() => {
    if (!on) return;
    const el = box.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const ease = (to: { x: number; y: number }) => {
      Animated.spring(x, { toValue: to.x, useNativeDriver: false, speed: 30, bounciness: 0 }).start();
      Animated.spring(y, { toValue: to.y, useNativeDriver: false, speed: 30, bounciness: 0 }).start();
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.current = true;
      ease({ x: Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)), y: Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)) });
    };
    const leave = () => { pointer.current = false; ease({ x: 0, y: 0 }); };
    // the phone's tilt: side to side (gamma) and towards you (beta, held at about 45°)
    const orient = (e: DeviceOrientationEvent) => {
      if (pointer.current || e.gamma == null || e.beta == null) return;
      ease({ x: Math.max(-1, Math.min(1, e.gamma / 30)), y: Math.max(-1, Math.min(1, (e.beta - 45) / 30)) });
    };
    const ask = () => {
      const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
      if (askedMotion || !D?.requestPermission) return;
      askedMotion = true;
      D.requestPermission().catch(() => {});
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);
    el.addEventListener('pointerup', leave);
    el.addEventListener('click', ask);
    window.addEventListener('deviceorientation', orient);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointercancel', leave);
      el.removeEventListener('pointerup', leave);
      el.removeEventListener('click', ask);
      window.removeEventListener('deviceorientation', orient);
    };
  }, [on, x, y]);

  if (!on) return <>{children}</>;
  const foil = FOIL.includes(tier);
  const g = Math.max(width, height) * 1.6;
  return (
    <View ref={box} style={{ width, height, ...({ touchAction: 'pan-y' } as object) }}>
      <Animated.View
        style={{
          width, height,
          transform: [
            { perspective: 900 },
            { rotateY: x.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) },
            { rotateX: y.interpolate({ inputRange: [-1, 1], outputRange: ['7deg', '-7deg'] }) },
          ],
        }}
      >
        {children}
        {/* the light: a soft glare under your finger, and a rainbow on foil */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
          <Animated.View
            style={{
              position: 'absolute', width: g, height: g, left: width / 2 - g / 2, top: height / 2 - g / 2,
              opacity: Animated.add(Animated.multiply(x, x), Animated.multiply(y, y)).interpolate({ inputRange: [0, 0.05, 2], outputRange: [0, 0.6, 1] }),
              transform: [
                { translateX: x.interpolate({ inputRange: [-1, 1], outputRange: [-width / 2, width / 2] }) },
                { translateY: y.interpolate({ inputRange: [-1, 1], outputRange: [-height / 2, height / 2] }) },
              ],
            }}
          >
            <Svg width={g} height={g}>
              <Defs>
                <RadialGradient id="tiltglare" cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.32} />
                  <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity={0.08} />
                  <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect width={g} height={g} fill="url(#tiltglare)" />
            </Svg>
          </Animated.View>
          {foil ? (
            <Animated.View
              style={{
                position: 'absolute', top: -height, width: width * 3, height: height * 3, left: -width,
                opacity: Animated.add(Animated.multiply(x, x), Animated.multiply(y, y)).interpolate({ inputRange: [0, 2], outputRange: [0.08, tier === 'gold' ? 0.22 : 0.36] }),
                transform: [{ translateX: x.interpolate({ inputRange: [-1, 1], outputRange: [width * 0.6, -width * 0.6] }) }, { rotate: '25deg' }],
              }}
            >
              <Svg width={width * 3} height={height * 3}>
                <Defs>
                  <LinearGradient id={`tiltfoil${tier}`} x1="0" y1="0" x2="1" y2="0">
                    {foilStops(tier)}
                  </LinearGradient>
                </Defs>
                <Rect width={width * 3} height={height * 3} fill={`url(#tiltfoil${tier})`} />
              </Svg>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>
    </View>
  );
}

/** the foil's colours across the card, clear at both ends */
function foilStops(tier: Tier) {
  const cols = tier === 'gold' ? ['#FFF6D0', '#F5C542', '#FFFFFF', '#E8B53A', '#FFF6D0'] : ['#FF6EC7', '#FDE68A', '#86EFAC', '#67E8F9', '#A78BFA', '#FF6EC7'];
  return [
    <Stop key="s" offset="0" stopColor="#FFFFFF" stopOpacity={0} />,
    ...cols.map((col, i) => <Stop key={i} offset={`${0.3 + (i / (cols.length - 1)) * 0.4}`} stopColor={col} stopOpacity={0.9} />),
    <Stop key="e" offset="1" stopColor="#FFFFFF" stopOpacity={0} />,
  ];
}
