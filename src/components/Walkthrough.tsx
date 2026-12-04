/**
 * A short full-screen walkthrough: one idea per screen, big icon, a line or two, dots, Next.
 * Swipe or tap Next/Back; Skip closes it at any point. The slides come from Intro.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Platform, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Button } from './ui';
import { c, font, space } from '@/theme/tokens';

export interface Slide {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  title: string;
  body: string;
  /** Replaces the icon on the first screen: the app's wordmark. */
  hero?: React.ReactNode;
}

const native = Platform.OS !== 'web';

export function Walkthrough({ slides, done, onClose }: { slides: Slide[]; done: string; onClose: () => void }) {
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.Value(0)).current;
  const last = i === slides.length - 1;
  const s = slides[i];

  const go = (to: number) => {
    if (to < 0 || to >= slides.length || to === i) return;
    const dir = to > i ? 1 : -1;
    fade.setValue(0);
    shift.setValue(24 * dir);
    setI(to);
  };
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: native }),
      Animated.timing(shift, { toValue: 0, duration: 260, useNativeDriver: native }),
    ]).start();
  }, [i, fade, shift]);

  const goRef = useRef(go);
  goRef.current = go;
  const iRef = useRef(i);
  iRef.current = i;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => {
      if (g.dx < -40) goRef.current(iRef.current + 1);
      else if (g.dx > 40) goRef.current(iRef.current - 1);
    },
  })).current;

  return (
    <Modal animationType="fade" visible onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg }} {...pan.panHandlers} accessibilityViewIsModal>
        <View style={{ flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', padding: space(5), paddingTop: space(6) }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.6, color: c.faint }}>{i + 1} / {slides.length}</Text>
            {!last ? (
              <Pressable onPress={onClose} accessibilityRole="button" hitSlop={12}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: c.muted }}>Skip</Text>
              </Pressable>
            ) : null}
          </View>

          <Animated.View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: space(5), opacity: fade, transform: [{ translateX: shift }] }}>
            {s.hero ?? (
              <View style={{ width: 168, height: 168, alignItems: 'center', justifyContent: 'center' }}>
                <Svg width={168} height={168} style={{ position: 'absolute' }}>
                  <Defs>
                    <RadialGradient id={`wg${i}`} cx="50%" cy="50%" r="50%">
                      <Stop offset="0" stopColor={s.color} stopOpacity={0.42} />
                      <Stop offset="1" stopColor={s.color} stopOpacity={0} />
                    </RadialGradient>
                  </Defs>
                  <Circle cx={84} cy={84} r={84} fill={`url(#wg${i})`} />
                  <Circle cx={84} cy={84} r={50} fill={c.surface} stroke={s.color} strokeWidth={2} />
                </Svg>
                <Ionicons name={s.icon} size={44} color={s.color} />
              </View>
            )}
            <View style={{ gap: space(3), alignItems: 'center' }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, lineHeight: 34, color: c.text, textAlign: 'center' }} accessibilityRole="header">{s.title}</Text>
              <Text style={{ fontFamily: font.body, fontSize: 16, lineHeight: 23, color: c.muted, textAlign: 'center', maxWidth: 400 }}>{s.body}</Text>
            </View>
          </Animated.View>

          <View style={{ gap: space(4) }}>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
              {slides.map((x, k) => (
                <Pressable key={k} onPress={() => go(k)} accessibilityRole="button" accessibilityLabel={`Screen ${k + 1}: ${x.title}`} hitSlop={6}>
                  <View style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? s.color : c.border }} />
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: space(2) }}>
              {i > 0 ? <View style={{ flex: 1 }}><Button variant="secondary" title="Back" onPress={() => go(i - 1)} /></View> : null}
              <View style={{ flex: 2 }}><Button title={last ? done : 'Next'} onPress={last ? onClose : () => go(i + 1)} /></View>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
