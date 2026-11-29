/**
 * The DEEP CUT answer animation: a wrestler climbs a ladder and splashes through a table in the
 * middle of the ring. The rarer the answer, the taller the ladder, the higher the jump and the more
 * old-school camera flashes go off in the crowd. A wrong answer is a botch: they slip off the ladder.
 * Plain Views + Animated (works on web and phones, no extra libraries).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Text, View } from 'react-native';
import { c, font } from '@/theme/tokens';
import { splashPlan } from './logic';

const H = 300;
const MAT_Y = H - 64; // top edge of the mat
const RUNG = 15;
const native = Platform.OS !== 'web';

type Props = { rarity: number; correct: boolean; points?: number | null; label: string; onDone?: () => void };

export function Splash({ rarity, correct, points, label, onDone }: Props) {
  const [w, setW] = useState(340);
  const plan = useMemo(() => splashPlan(rarity, correct), [rarity, correct]);
  const ladderH = plan.ladderRungs * RUNG + 8;
  const ladderX = w * 0.16;
  const tableX = w * 0.6;
  const topY = MAT_Y + 6 - ladderH; // feet on the top rung
  const air = Math.min(plan.jump, topY - 46); // never leaves the frame
  const tableTop = MAT_Y - 4;

  const climb = useRef(new Animated.Value(0)).current;
  const jump = useRef(new Animated.Value(0)).current;
  const impact = useRef(new Animated.Value(0)).current;
  const fall = useRef(new Animated.Value(0)).current;
  const wobble = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const flashes = useMemo(
    () => Array.from({ length: plan.flashes }, (_, i) => ({ v: new Animated.Value(0), x: (Math.sin(i * 12.9898) * 43758.5453) % 1, y: (Math.sin(i * 78.233) * 12543.11) % 1, big: i % 4 === 0 })),
    [plan.flashes],
  );

  useEffect(() => {
    let cancelled = false;
    const t = (v: Animated.Value, ms: number, easing = Easing.inOut(Easing.quad), to = 1) => Animated.timing(v, { toValue: to, duration: ms, easing, useNativeDriver: native });
    const shakeIt = () =>
      Animated.sequence(
        [plan.shake, -plan.shake, plan.shake * 0.6, -plan.shake * 0.6, plan.shake * 0.3, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 45, useNativeDriver: native })),
      );
    const flashIt = () =>
      Animated.parallel(
        flashes.map((f, i) =>
          Animated.sequence([
            Animated.delay(Math.abs(f.x) * 500 + (i % 3) * 120),
            Animated.timing(f.v, { toValue: 1, duration: 50, useNativeDriver: native }),
            Animated.timing(f.v, { toValue: 0, duration: 260, useNativeDriver: native }),
            Animated.delay(150 + Math.abs(f.y) * 400),
            Animated.timing(f.v, { toValue: f.big ? 1 : 0.7, duration: 50, useNativeDriver: native }),
            Animated.timing(f.v, { toValue: 0, duration: 300, useNativeDriver: native }),
          ]),
        ),
      );
    const steps = correct
      ? Animated.sequence([
          t(climb, 260 * plan.ladderRungs, Easing.linear),
          Animated.delay(260),
          t(jump, 520 + plan.jump * 4, Easing.linear),
          Animated.parallel([t(impact, 260, Easing.out(Easing.quad)), shakeIt(), flashIt(), Animated.sequence([Animated.delay(120), Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: native })])]),
        ])
      : Animated.sequence([
          t(climb, 240 * plan.ladderRungs, Easing.linear),
          Animated.sequence([t(wobble, 140, Easing.linear, 1), t(wobble, 140, Easing.linear, -1), t(wobble, 140, Easing.linear, 1)]),
          t(fall, 520, Easing.in(Easing.quad)),
          Animated.parallel([shakeIt(), flashIt(), Animated.spring(pop, { toValue: 1, friction: 6, useNativeDriver: native })]),
        ]);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          [climb, jump, impact, fall, pop].forEach((v) => v.setValue(1));
          if (!correct) jump.setValue(0);
          onDone?.();
          return;
        }
        steps.start(({ finished }) => finished && !cancelled && onDone?.());
      });
    return () => {
      cancelled = true;
      steps.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correct, plan]);

  // ---- the wrestler's path -------------------------------------------------------------------
  const startY = MAT_Y + 6;
  const climbY = climb.interpolate({ inputRange: [0, 1], outputRange: [startY, topY] });
  const jumpX = jump.interpolate({ inputRange: [0, 1], outputRange: [0, tableX - ladderX] });
  const jumpY = jump.interpolate({ inputRange: [0, 0.38, 1], outputRange: [0, -air, tableTop + 10 - topY] });
  const jumpRot = jump.interpolate({ inputRange: [0, 0.3, 0.7, 1], outputRange: ['0deg', '-25deg', '60deg', '90deg'] });
  const sink = impact.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });
  const fallX = fall.interpolate({ inputRange: [0, 1], outputRange: [0, 38] });
  const fallY = fall.interpolate({ inputRange: [0, 1], outputRange: [0, MAT_Y + 26 - topY] });
  // botch: wobble (−1…1) then fall (adds 0…1) → one rotation track
  const botchRot = Animated.add(wobble, fall).interpolate({ inputRange: [-1, 0, 1, 2], outputRange: ['-12deg', '0deg', '12deg', '100deg'] });

  const crowdRows = [20, 42, 64, 86, 108, 130];
  return (
    <View
      onLayout={(e) => setW(Math.max(260, e.nativeEvent.layout.width))}
      accessible
      accessibilityLabel={correct ? `${label}. ${points ?? 0} points.` : 'Botched — not a correct answer.'}
      style={{ height: H, borderRadius: 16, overflow: 'hidden', backgroundColor: '#0B0B10', borderWidth: 1, borderColor: c.border }}
    >
      <Animated.View style={{ flex: 1, transform: [{ translateX: shake }] }}>
        {/* the crowd, in the dark */}
        {crowdRows.map((y, r) => (
          <View key={y} style={{ position: 'absolute', top: y, left: -8, right: -8, flexDirection: 'row', justifyContent: 'space-between' }}>
            {Array.from({ length: Math.ceil(w / 15) + 1 }, (_, i) => (
              <View key={i} style={{ width: 11, height: 13, borderTopLeftRadius: 6, borderTopRightRadius: 6, marginLeft: r % 2 ? 7 : 0, backgroundColor: r % 2 ? '#1B1C24' : '#16171E' }} />
            ))}
          </View>
        ))}
        {/* camera flashes */}
        {flashes.map((f, i) => (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={{ position: 'absolute', left: 8 + Math.abs(f.x) * (w - 28), top: 12 + Math.abs(f.y) * 128, opacity: f.v, transform: [{ scale: f.v.interpolate({ inputRange: [0, 1], outputRange: [0.4, f.big ? 1.25 : 0.9] }) }] }}
          >
            <View style={{ position: 'absolute', left: -9, top: 3, width: 24, height: 1.5, backgroundColor: '#FFFFFF' }} />
            <View style={{ position: 'absolute', left: 2.5, top: -8, width: 1.5, height: 24, backgroundColor: '#FFFFFF' }} />
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFFFFF', shadowColor: '#FFFFFF', shadowOpacity: 1, shadowRadius: 10 }} />
          </Animated.View>
        ))}
        {/* ring lights glow */}
        <View style={{ position: 'absolute', left: w * 0.1, right: w * 0.1, top: MAT_Y - 90, height: 120, borderRadius: 200, backgroundColor: 'rgba(242,193,78,0.05)' }} />

        {/* posts + back ropes */}
        {[10, w - 16].map((x) => (
          <View key={x} style={{ position: 'absolute', left: x, top: MAT_Y - 62, width: 6, height: 68, backgroundColor: '#5B5E6B', borderRadius: 2 }}>
            {[4, 18, 32].map((y) => <View key={y} style={{ position: 'absolute', left: -2, top: y, width: 10, height: 9, borderRadius: 2, backgroundColor: c.primary }} />)}
          </View>
        ))}
        {[-56, -42, -28].map((dy, i) => (
          <View key={dy} style={{ position: 'absolute', left: 14, right: 14, top: MAT_Y + dy + 4, height: 2.5, borderRadius: 2, backgroundColor: i === 1 ? '#E9E3D6' : c.primary, opacity: 0.85 }} />
        ))}

        {/* mat + apron */}
        <View style={{ position: 'absolute', left: 6, right: 6, top: MAT_Y, height: 22, backgroundColor: '#D8D1C2', borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
        <View style={{ position: 'absolute', left: 6, right: 6, top: MAT_Y + 22, height: 42, backgroundColor: '#1D1E26', borderTopWidth: 3, borderTopColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.displayHeavy, color: 'rgba(244,238,227,0.28)', letterSpacing: 6, fontSize: 15 }}>DEEP CUT</Text>
        </View>

        {/* the table, with the opponent lying on it */}
        <View style={{ position: 'absolute', left: tableX - 38, top: tableTop - 2, width: 76, height: 22 }}>
          {[0, 1].map((half) => (
            <Animated.View
              key={half}
              style={{
                position: 'absolute', left: half ? 38 : 0, top: 0, width: 38, height: 22,
                transform: [
                  { translateY: impact.interpolate({ inputRange: [0, 1], outputRange: [0, 10] }) },
                  { translateX: impact.interpolate({ inputRange: [0, 1], outputRange: [0, half ? 8 : -8] }) },
                  { rotate: impact.interpolate({ inputRange: [0, 1], outputRange: ['0deg', half ? '28deg' : '-28deg'] }) },
                ],
              }}
            >
              <View style={{ height: 5, backgroundColor: '#8A5A33', borderRadius: 1 }} />
              <View style={{ position: 'absolute', left: half ? 30 : 4, top: 5, width: 3, height: 17, backgroundColor: '#6B6F7C' }} />
            </Animated.View>
          ))}
          {/* opponent */}
          <Animated.View style={{ position: 'absolute', left: 8, top: -9, flexDirection: 'row', alignItems: 'center', transform: [{ translateY: sink }] }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: '#C99A78' }} />
            <View style={{ width: 22, height: 9, backgroundColor: '#C99A78', borderRadius: 3, marginLeft: 1 }} />
            <View style={{ width: 9, height: 9, backgroundColor: c.smackdown, borderRadius: 2 }} />
            <View style={{ width: 18, height: 6, backgroundColor: '#C99A78', borderRadius: 3 }} />
          </Animated.View>
        </View>

        {/* the ladder */}
        <View style={{ position: 'absolute', left: ladderX - 15, top: MAT_Y + 10 - ladderH, width: 30, height: ladderH }}>
          <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: c.gold, borderRadius: 2 }} />
          <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 4, backgroundColor: c.gold, borderRadius: 2 }} />
          {Array.from({ length: plan.ladderRungs }, (_, i) => (
            <View key={i} style={{ position: 'absolute', left: 3, right: 3, top: 4 + i * RUNG, height: 3, backgroundColor: '#C99A2E' }} />
          ))}
        </View>

        {/* the high-flyer */}
        <Animated.View
          style={{
            position: 'absolute', left: ladderX - 8, top: 0, width: 16, height: 40,
            transform: [
              { translateY: climbY },
              { translateX: correct ? jumpX : fallX },
              { translateY: correct ? Animated.add(jumpY, sink) : fallY },
              { translateY: -40 },
              { rotate: correct ? jumpRot : botchRot },
            ],
          }}
        >
          <Wrestler />
        </Animated.View>

        {/* the call */}
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: 18, alignItems: 'center', opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}
        >
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 44, color: correct ? c.gold : c.bad, textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 8 }}>
            {correct ? `+${points ?? 0}` : 'BOTCH'}
          </Text>
          <Text style={{ fontFamily: font.display, fontSize: 18, letterSpacing: 2, color: c.text, textTransform: 'uppercase', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 }}>{label}</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** A tiny, faceless wrestler: head, torso, belt-red trunks, boots. */
function Wrestler() {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#E0B48F' }} />
      <View style={{ width: 15, height: 13, backgroundColor: '#E0B48F', borderTopLeftRadius: 4, borderTopRightRadius: 4, marginTop: 1 }} />
      <View style={{ width: 15, height: 6, backgroundColor: c.primary }} />
      <View style={{ flexDirection: 'row', gap: 3 }}>
        <View style={{ width: 5, height: 8, backgroundColor: '#E0B48F' }} />
        <View style={{ width: 5, height: 8, backgroundColor: '#E0B48F' }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        <View style={{ width: 5, height: 4, backgroundColor: '#1A1A1F' }} />
        <View style={{ width: 5, height: 4, backgroundColor: '#1A1A1F' }} />
      </View>
    </View>
  );
}
