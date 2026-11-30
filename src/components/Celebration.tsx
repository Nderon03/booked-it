/**
 * A short, clean "done" moment used across the app (picks confirmed, …): the belt drops in,
 * a gold plate stamps the message, a few sparks fly. Then clear next steps — no dead ends.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Text, View } from 'react-native';
import { BeltMark } from './Logo';
import { Button, P } from './ui';
import { c, font, radius, space } from '@/theme/tokens';

const native = Platform.OS !== 'web';

export function Celebration({ visible, title, body, primary, secondary }: {
  visible: boolean;
  title: string;
  body?: string;
  primary: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
}) {
  const drop = useRef(new Animated.Value(0)).current;
  const stamp = useRef(new Animated.Value(0)).current;
  const sparks = useRef(new Animated.Value(0)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;
  const bits = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2, d: 70 + (i % 3) * 22, color: [c.gold, c.primary, '#FFFFFF'][i % 3] })), []);

  useEffect(() => {
    if (!visible) { [drop, stamp, sparks, fadeIn].forEach((v) => v.setValue(0)); return; }
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (cancelled) return;
      if (reduce) { [drop, stamp, fadeIn].forEach((v) => v.setValue(1)); return; }
      Animated.sequence([
        Animated.timing(fadeIn, { toValue: 1, duration: 180, useNativeDriver: native }),
        Animated.spring(drop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: native }),
        Animated.parallel([
          Animated.timing(stamp, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2.2)), useNativeDriver: native }),
          Animated.timing(sparks, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: native }),
        ]),
      ]).start();
    });
    return () => { cancelled = true; };
  }, [visible, drop, stamp, sparks, fadeIn]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={secondary?.onPress ?? primary.onPress}>
      <Animated.View style={{ flex: 1, backgroundColor: 'rgba(8,8,12,0.86)', alignItems: 'center', justifyContent: 'center', padding: space(6), opacity: fadeIn }}>
        <View style={{ width: '100%', maxWidth: 380, alignItems: 'center', gap: space(5) }}>
          <View style={{ height: 150, alignItems: 'center', justifyContent: 'center' }}>
            {bits.map((b, i) => (
              <Animated.View
                key={i}
                style={{
                  position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: b.color,
                  opacity: sparks.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                  transform: [
                    { translateX: sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(b.a) * b.d] }) },
                    { translateY: sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(b.a) * b.d] }) },
                  ],
                }}
              />
            ))}
            <Animated.View style={{ transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-140, 0] }) }, { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
              <BeltMark size={92} />
            </Animated.View>
          </View>
          <Animated.View style={{ alignItems: 'center', gap: space(2), opacity: stamp, transform: [{ scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) }, { rotate: '-2deg' }] }}>
            <View style={{ backgroundColor: c.gold, paddingHorizontal: space(4), paddingVertical: space(1.5), borderRadius: radius.sm }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, letterSpacing: 1, color: c.onGold }}>{title.toUpperCase()}</Text>
            </View>
          </Animated.View>
          {body ? <P muted style={{ textAlign: 'center', maxWidth: 320 }}>{body}</P> : null}
          <View style={{ width: '100%', gap: space(2) }}>
            <Button title={primary.label} onPress={primary.onPress} />
            {secondary ? <Button title={secondary.label} variant="ghost" onPress={secondary.onPress} /> : null}
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}
