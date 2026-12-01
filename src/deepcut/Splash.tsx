/**
 * The DEEP CUT answer animation: a wrestler climbs a ladder and splashes through a table in the
 * middle of the ring, in front of a packed crowd. The rarer the answer, the bigger the moment:
 *   chalk → a few flashes · solid → front rows cheer · off the top rope → shockwave, half the
 *   building up · deep cut → slow-motion jump under a spotlight, whiteout, signs, everyone up ·
 *   the deepest cut → all of that plus confetti.
 * A wrong answer is a botch: they slip off the ladder and the crowd sits on its hands.
 * Plain Views + Animated (web and phones, no extra libraries).
 */
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Text, View } from 'react-native';
import { c, font } from '@/theme/tokens';
import { splashPlan } from './logic';

const H = 300;
const MAT_Y = H - 64; // top edge of the mat
const RUNG = 15;
const native = Platform.OS !== 'web';
const rand = (i: number, salt = 1) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

const SKIN = ['#E8C3A0', '#C99A78', '#A9744F', '#8A5A3C', '#5E3B28', '#F1D2B6'];
const SHIRT = ['#3B3F52', '#5A2E33', '#2E4A5A', '#4A3B5A', '#5A4A2E', '#2E5A44', '#6B6F7C', '#7A2E2E', '#22324F'];
// back row first: smaller, darker, further away
const ROWS = [
  { y: 8, s: 0.72, o: 0.38 }, { y: 30, s: 0.8, o: 0.46 }, { y: 54, s: 0.88, o: 0.55 },
  { y: 80, s: 0.96, o: 0.64 }, { y: 108, s: 1.04, o: 0.74 }, { y: 138, s: 1.12, o: 0.84 },
];
const SIGN_TEXT = ['WOW', '10/10', 'DEEP CUT!', 'OMG', 'YES!', 'HOLY!'];

type Props = { rarity: number; correct: boolean; points?: number | null; label: string; onDone?: () => void; onImpact?: () => void };

export function Splash({ rarity, correct, points, label, onDone, onImpact }: Props) {
  const [w, setW] = useState(340);
  const plan = useMemo(() => splashPlan(rarity, correct), [rarity, correct]);
  const ladderH = plan.ladderRungs * RUNG + 8;
  const ladderX = w * 0.16;
  const tableX = w * 0.6;
  const topY = MAT_Y + 6 - ladderH; // feet on the top rung
  const air = Math.min(plan.jump, topY - 46); // never leaves the frame
  const tableTop = MAT_Y - 4;

  const v = useRef({
    climb: new Animated.Value(0), jump: new Animated.Value(0), impact: new Animated.Value(0), fall: new Animated.Value(0),
    wobble: new Animated.Value(0), shake: new Animated.Value(0), pop: new Animated.Value(0), cheer: new Animated.Value(0),
    bob: new Animated.Value(0), white: new Animated.Value(0), wave: new Animated.Value(0), confetti: new Animated.Value(0), spot: new Animated.Value(0),
  }).current;
  const flashes = useMemo(() => Array.from({ length: plan.flashes }, (_, i) => ({ v: new Animated.Value(0), x: rand(i, 1), y: rand(i, 2), big: i % 4 === 0 })), [plan.flashes]);

  useEffect(() => {
    let cancelled = false;
    const t = (val: Animated.Value, ms: number, easing = Easing.inOut(Easing.quad), to = 1) => Animated.timing(val, { toValue: to, duration: ms, easing, useNativeDriver: native });
    const none = () => Animated.delay(0);
    const shakeIt = () =>
      Animated.sequence([plan.shake, -plan.shake, plan.shake * 0.6, -plan.shake * 0.6, plan.shake * 0.3, 0].map((x) => Animated.timing(v.shake, { toValue: x, duration: 45, useNativeDriver: native })));
    const flashIt = () =>
      Animated.parallel(
        flashes.map((f, i) =>
          Animated.sequence([
            Animated.delay(f.x * 500 + (i % 3) * 120),
            Animated.timing(f.v, { toValue: 1, duration: 50, useNativeDriver: native }),
            Animated.timing(f.v, { toValue: 0, duration: 260, useNativeDriver: native }),
            Animated.delay(150 + f.y * 500),
            Animated.timing(f.v, { toValue: f.big ? 1 : 0.7, duration: 50, useNativeDriver: native }),
            Animated.timing(f.v, { toValue: 0, duration: 300, useNativeDriver: native }),
          ]),
        ),
      );
    // the crowd always shuffles a little
    const bob = Animated.loop(Animated.sequence([t(v.bob, 700, Easing.inOut(Easing.sin)), t(v.bob, 700, Easing.inOut(Easing.sin), 0)]));
    bob.start();
    const cheer = () =>
      plan.cheerRows
        ? Animated.sequence([
            t(v.cheer, 180, Easing.out(Easing.back(2))),
            Animated.loop(Animated.sequence([t(v.cheer, 220, Easing.inOut(Easing.quad), 0.55), t(v.cheer, 220, Easing.inOut(Easing.quad), 1)]), { iterations: plan.tier >= 3 ? 5 : 2 }),
          ])
        : none();
    const impactFx = () =>
      Animated.parallel([
        t(v.impact, 260, Easing.out(Easing.quad)),
        shakeIt(),
        flashIt(),
        cheer(),
        plan.whiteout ? Animated.sequence([Animated.timing(v.white, { toValue: plan.whiteout, duration: 40, useNativeDriver: native }), t(v.white, 450, Easing.out(Easing.quad), 0)]) : none(),
        plan.shockwave ? t(v.wave, 520, Easing.out(Easing.cubic)) : none(),
        plan.confetti ? t(v.confetti, 2600, Easing.linear) : none(),
        Animated.sequence([Animated.delay(120), Animated.spring(v.pop, { toValue: 1, friction: 5, useNativeDriver: native })]),
      ]);
    const steps = correct
      ? Animated.sequence([
          Animated.parallel([t(v.climb, 260 * plan.ladderRungs, Easing.linear), plan.spotlight ? t(v.spot, 600) : none()]),
          Animated.delay(plan.tier >= 3 ? 420 : 260),
          t(v.jump, (520 + plan.jump * 4) * plan.slowmo, plan.slowmo > 1 ? Easing.inOut(Easing.sin) : Easing.linear),
          Animated.parallel([impactFx(), plan.spotlight ? t(v.spot, 400, Easing.linear, 0) : none()]),
        ])
      : Animated.sequence([
          t(v.climb, 240 * plan.ladderRungs, Easing.linear),
          Animated.sequence([t(v.wobble, 140, Easing.linear, 1), t(v.wobble, 140, Easing.linear, -1), t(v.wobble, 140, Easing.linear, 1)]),
          t(v.fall, 520, Easing.in(Easing.quad)),
          Animated.parallel([shakeIt(), flashIt(), Animated.spring(v.pop, { toValue: 1, friction: 6, useNativeDriver: native })]),
        ]);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          bob.stop();
          [v.climb, v.impact, v.pop].forEach((x) => x.setValue(1));
          if (correct) v.jump.setValue(1); else { v.wobble.setValue(1); v.fall.setValue(1); }
          if (plan.cheerRows) v.cheer.setValue(1);
          onDone?.();
          return;
        }
        steps.start(({ finished }) => finished && !cancelled && onDone?.());
        // the moment of impact (for the crowd pop): same timings as the sequence above
        const at = correct ? 260 * plan.ladderRungs + (plan.tier >= 3 ? 420 : 260) + (520 + plan.jump * 4) * plan.slowmo : 240 * plan.ladderRungs + 420 + 520;
        impactTimer = setTimeout(() => { if (!cancelled) onImpact?.(); }, at);
      });
    let impactTimer: ReturnType<typeof setTimeout> | undefined;
    return () => {
      if (impactTimer) clearTimeout(impactTimer);
      cancelled = true;
      steps.stop();
      bob.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [correct, plan]);

  // ---- the wrestler's path -------------------------------------------------------------------
  const startY = MAT_Y + 6;
  const climbY = v.climb.interpolate({ inputRange: [0, 1], outputRange: [startY, topY] });
  const jumpX = v.jump.interpolate({ inputRange: [0, 1], outputRange: [0, tableX - ladderX] });
  const jumpY = v.jump.interpolate({ inputRange: [0, 0.38, 1], outputRange: [0, -air, tableTop + 10 - topY] });
  const jumpRot = v.jump.interpolate({ inputRange: [0, 0.3, 0.7, 1], outputRange: ['0deg', '-25deg', '60deg', '90deg'] });
  const sink = v.impact.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });
  const fallX = v.fall.interpolate({ inputRange: [0, 1], outputRange: [0, 38] });
  const fallY = v.fall.interpolate({ inputRange: [0, 1], outputRange: [0, MAT_Y + 26 - topY] });
  const botchRot = Animated.add(v.wobble, v.fall).interpolate({ inputRange: [-1, 0, 1, 2], outputRange: ['-12deg', '0deg', '12deg', '100deg'] });

  return (
    <View
      onLayout={(e) => setW(Math.max(260, e.nativeEvent.layout.width))}
      accessible
      accessibilityLabel={correct ? `${label}. ${points ?? 0} points.` : 'Botched — not a correct answer.'}
      style={{ height: H, borderRadius: 16, overflow: 'hidden', backgroundColor: '#0B0B10', borderWidth: 1, borderColor: c.border }}
    >
      <Animated.View style={{ flex: 1, transform: [{ translateX: v.shake }] }}>
        <Crowd w={w} cheer={v.cheer} bob={v.bob} cheerRows={plan.cheerRows} />

        {/* fan signs go up for the big ones */}
        {plan.signs
          ? SIGN_TEXT.map((txt, i) => (
              <Animated.View
                key={txt}
                style={{
                  position: 'absolute', left: 10 + rand(i, 7) * (w - 70), top: 96 + (i % 2) * 32, opacity: v.cheer,
                  transform: [{ translateY: v.cheer.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }, { rotate: `${(rand(i, 9) - 0.5) * 16}deg` }],
                }}
              >
                <View style={{ backgroundColor: '#F4EEE3', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 1 }}>
                  <Text style={{ fontFamily: font.displayHeavy, fontSize: 9, color: i % 2 ? c.primary : '#14151B' }}>{txt}</Text>
                </View>
              </Animated.View>
            ))
          : null}

        {/* camera flashes */}
        {flashes.map((f, i) => (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={{ position: 'absolute', left: 8 + f.x * (w - 28), top: 12 + f.y * 128, opacity: f.v, transform: [{ scale: f.v.interpolate({ inputRange: [0, 1], outputRange: [0.4, f.big ? 1.25 : 0.9] }) }] }}
          >
            <View style={{ position: 'absolute', left: -9, top: 3, width: 24, height: 1.5, backgroundColor: '#FFFFFF' }} />
            <View style={{ position: 'absolute', left: 2.5, top: -8, width: 1.5, height: 24, backgroundColor: '#FFFFFF' }} />
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFFFFF', shadowColor: '#FFFFFF', shadowOpacity: 1, shadowRadius: 10 }} />
          </Animated.View>
        ))}

        {/* spotlight on the top of the ladder */}
        {plan.spotlight ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: ladderX - 34, top: -20, width: 68, height: topY + 30, opacity: v.spot.interpolate({ inputRange: [0, 1], outputRange: [0, 0.16] }), backgroundColor: '#FFF6D8', borderBottomLeftRadius: 40, borderBottomRightRadius: 40 }} />
        ) : null}

        {/* posts + back ropes */}
        {[10, w - 16].map((x) => (
          <View key={x} style={{ position: 'absolute', left: x, top: MAT_Y - 62, width: 6, height: 68, backgroundColor: '#5B5E6B', borderRadius: 2 }}>
            {[4, 18, 32].map((y) => <View key={y} style={{ position: 'absolute', left: -2, top: y, width: 10, height: 9, borderRadius: 2, backgroundColor: c.primary }} />)}
          </View>
        ))}
        {[-56, -42, -28].map((dy, i) => (
          <View key={dy} style={{ position: 'absolute', left: 14, right: 14, top: MAT_Y + dy + 4, height: 2.5, borderRadius: 2, backgroundColor: i === 1 ? '#E9E3D6' : c.primary, opacity: 0.9 }} />
        ))}

        {/* mat + apron */}
        <View style={{ position: 'absolute', left: 6, right: 6, top: MAT_Y, height: 22, backgroundColor: '#D8D1C2', borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
        <View style={{ position: 'absolute', left: 6, right: 6, top: MAT_Y + 22, height: 42, backgroundColor: '#1D1E26', borderTopWidth: 3, borderTopColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.displayHeavy, color: 'rgba(244,238,227,0.28)', letterSpacing: 6, fontSize: 15 }}>DEEP CUT</Text>
        </View>

        {/* shockwave across the mat */}
        {plan.shockwave ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute', left: tableX - 40, top: tableTop - 14, width: 80, height: 28, borderRadius: 40, borderWidth: 2, borderColor: plan.tier >= 3 ? c.gold : '#FFFFFF',
              opacity: v.wave.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.9, 0] }),
              transform: [{ scaleX: v.wave.interpolate({ inputRange: [0, 1], outputRange: [0.3, 3.2] }) }, { scaleY: v.wave.interpolate({ inputRange: [0, 1], outputRange: [0.3, 2.2] }) }],
            }}
          />
        ) : null}

        {/* the table, with the opponent lying on it */}
        <View style={{ position: 'absolute', left: tableX - 38, top: tableTop - 2, width: 76, height: 22 }}>
          {[0, 1].map((half) => (
            <Animated.View
              key={half}
              style={{
                position: 'absolute', left: half ? 38 : 0, top: 0, width: 38, height: 22,
                transform: [
                  { translateY: v.impact.interpolate({ inputRange: [0, 1], outputRange: [0, 10] }) },
                  { translateX: v.impact.interpolate({ inputRange: [0, 1], outputRange: [0, half ? 8 : -8] }) },
                  { rotate: v.impact.interpolate({ inputRange: [0, 1], outputRange: ['0deg', half ? '28deg' : '-28deg'] }) },
                ],
              }}
            >
              <View style={{ height: 5, backgroundColor: '#8A5A33', borderRadius: 1 }} />
              <View style={{ position: 'absolute', left: half ? 30 : 4, top: 5, width: 3, height: 17, backgroundColor: '#6B6F7C' }} />
            </Animated.View>
          ))}
          <Animated.View style={{ position: 'absolute', left: 8, top: -9, flexDirection: 'row', alignItems: 'center', transform: [{ translateY: sink }] }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: '#C99A78' }} />
            <View style={{ width: 22, height: 9, backgroundColor: '#C99A78', borderRadius: 3, marginLeft: 1 }} />
            <View style={{ width: 9, height: 9, backgroundColor: c.smackdown, borderRadius: 2 }} />
            <View style={{ width: 18, height: 6, backgroundColor: '#C99A78', borderRadius: 3 }} />
          </Animated.View>
          {/* splinters */}
          {Array.from({ length: plan.splinters }, (_, i) => {
            const dir = rand(i, 3) - 0.5;
            const up = 20 + rand(i, 4) * (20 + plan.tier * 14);
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: 'absolute', left: 36, top: 0, width: 7, height: 2, backgroundColor: '#A87548',
                  opacity: v.impact.interpolate({ inputRange: [0, 0.05, 0.8, 1], outputRange: [0, 1, 1, 0.85] }),
                  transform: [
                    { translateX: v.impact.interpolate({ inputRange: [0, 1], outputRange: [0, dir * (60 + plan.tier * 20)] }) },
                    { translateY: v.impact.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -up, 16] }) },
                    { rotate: v.impact.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(dir > 0 ? 1 : -1) * (200 + rand(i, 5) * 300)}deg`] }) },
                  ],
                }}
              />
            );
          })}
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

        {/* confetti for the deepest cut */}
        {plan.confetti
          ? Array.from({ length: plan.confetti }, (_, i) => (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: 'absolute', left: rand(i, 11) * w, top: -10, width: 5, height: 8, borderRadius: 1,
                  backgroundColor: [c.gold, c.primary, '#FFFFFF', '#A88BFA'][i % 4],
                  opacity: v.confetti.interpolate({ inputRange: [0, 0.05, 0.85, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateY: v.confetti.interpolate({ inputRange: [0, 1], outputRange: [-rand(i, 12) * 80, H + 20] }) },
                    { translateX: v.confetti.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, (rand(i, 13) - 0.5) * 50, (rand(i, 14) - 0.5) * 30] }) },
                    { rotate: v.confetti.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 + rand(i, 15) * 720}deg`] }) },
                  ],
                }}
              />
            ))
          : null}

        {/* the flash of light on impact */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#FFFFFF', opacity: v.white }} />

        {/* the call */}
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: 18, alignItems: 'center', opacity: v.pop, transform: [{ scale: v.pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}
        >
          <Text style={{ fontFamily: font.displayHeavy, fontSize: plan.tier >= 3 ? 52 : 44, color: correct ? c.gold : c.bad, textShadowColor: plan.tier >= 3 ? 'rgba(242,193,78,0.7)' : 'rgba(0,0,0,0.8)', textShadowRadius: plan.tier >= 3 ? 18 : 8 }}>
            {correct ? `+${points ?? 0}` : 'BOTCH'}
          </Text>
          <View style={{ backgroundColor: 'rgba(11,11,16,0.72)', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 4 }}>
            <Text style={{ fontFamily: font.display, fontSize: 18, letterSpacing: 2, color: c.text, textTransform: 'uppercase' }}>{label}</Text>
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * The fans in the seats. Back rows are small and dim, front rows bigger and brighter. Everyone
 * sways a little; on a big moment the front rows (or the whole building) jump up, arms in the air.
 */
const Crowd = memo(function Crowd({ w, cheer, bob, cheerRows }: { w: number; cheer: Animated.Value; bob: Animated.Value; cheerRows: number }) {
  return (
    <>
      {ROWS.map((row, r) => {
        const cheers = r >= ROWS.length - cheerRows;
        const step = 17 * row.s;
        const n = Math.ceil(w / step) + 1;
        const sway = bob.interpolate({ inputRange: [0, 1], outputRange: r % 2 ? [0, -1.5] : [-1.5, 0] });
        const y = cheers ? Animated.add(sway, cheer.interpolate({ inputRange: [0, 1], outputRange: [0, -5 * row.s] })) : sway;
        return (
          <Animated.View key={r} style={{ position: 'absolute', top: row.y, left: -6 + (r % 2) * (step / 2), flexDirection: 'row', opacity: row.o, transform: [{ translateY: y }] }}>
            {Array.from({ length: n }, (_, i) => (
              <Fan key={i} s={row.s} seed={r * 100 + i} cheer={cheers && rand(r * 100 + i, 21) > 0.25 ? cheer : null} />
            ))}
          </Animated.View>
        );
      })}
    </>
  );
});

function Fan({ s, seed, cheer }: { s: number; seed: number; cheer: Animated.Value | null }) {
  const skin = SKIN[Math.floor(rand(seed, 31) * SKIN.length)];
  const shirt = SHIRT[Math.floor(rand(seed, 32) * SHIRT.length)];
  const hair = rand(seed, 33) > 0.45;
  const arm = 11 * s;
  const head = 9 * s;
  return (
    <View style={{ width: 17 * s, height: 24 * s, alignItems: 'center' }}>
      {cheer
        ? [-1, 1].map((side) => (
            <Animated.View
              key={side}
              style={{
                position: 'absolute', top: 2 * s, left: 8.5 * s + side * 5.5 * s - 1.5 * s, width: 3 * s, height: arm, borderRadius: 2, backgroundColor: skin,
                opacity: cheer.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                transform: [{ translateY: cheer.interpolate({ inputRange: [0, 1], outputRange: [arm, 0] }) }, { rotate: `${side * 14}deg` }],
              }}
            />
          ))
        : null}
      <View style={{ width: head, height: head, borderRadius: head / 2, backgroundColor: skin, marginTop: 4 * s, borderTopWidth: hair ? 2.5 * s : 0, borderTopColor: '#1A1612' }} />
      <View style={{ width: 14 * s, height: 11 * s, marginTop: 1, borderTopLeftRadius: 6 * s, borderTopRightRadius: 6 * s, backgroundColor: shirt }} />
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
