/**
 * Animated colours: draws the same thing in each colourway and slowly cross-fades between them,
 * so a livery shifts colour on the art and the card while keeping its exact shape. With reduced
 * motion (or `still`) it just shows the first colourway.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';

const native = Platform.OS !== 'web';
/** how long each colourway holds and blends, in ms */
const STEP = 2600;

export type Pair = [string, string];

export function Morph({ pairs, still, children }: { pairs: Pair[]; still?: boolean; children: (pair: Pair) => React.ReactNode }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let on = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (on) setReduced(!!v); }).catch(() => {});
    return () => { on = false; };
  }, []);
  const t = useRef(new Animated.Value(0)).current;
  const n = pairs.length;
  const run = !still && !reduced && n > 1;
  useEffect(() => {
    if (!run) return;
    const a = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: n, duration: STEP * n, easing: Easing.linear, useNativeDriver: native }),
      Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: native }),
    ]));
    a.start();
    return () => a.stop();
  }, [run, n, t]);
  if (!run) return <>{children(pairs[0])}</>;
  return (
    <View>
      {children(pairs[0])}
      {pairs.slice(1).map((p, k) => {
        const i = k + 1;
        // fade in towards its turn, hold, fade out as the next one comes
        const opacity = t.interpolate({ inputRange: [i - 0.6, i - 0.1, i + 0.4, i + 0.9], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' });
        return (
          <Animated.View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
            {children(p)}
          </Animated.View>
        );
      })}
    </View>
  );
}
