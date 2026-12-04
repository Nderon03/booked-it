/**
 * Awards night: a group's season awards handed out one at a time, full screen. Each award gets a
 * drum roll ("and the award for … goes to"), then the winner lands under a spotlight. The Wooden
 * Spoon comes second to last and the Champion closes the night, with confetti. Ends on the full
 * list, which you can share as a picture.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button } from './ui';
import { ShareShot, STORY_H, STORY_W } from './ShareShot';
import { BRAND, SITE } from './ShareCardButton';
import { loop, pulse, useClock } from './useClock';
import { c, font, radius, space } from '@/theme/tokens';

export interface NightAward {
  key: string;
  title: string;
  icon: string;
  blurb: string;
  /** winners' display names (ties share) */
  winners: string[];
  value: string;
  color: string;
}

const native = Platform.OS !== 'web';
const CONFETTI = ['#F5C451', '#FF4D6D', '#3DDC84', '#4D86F7', '#B07CFF', '#FFFFFF'];

/** Champion last, Wooden Spoon just before it, everything else first in the order given. */
export function runningOrder<T extends { key: string }>(awards: T[]): T[] {
  const rank = (k: string) => (k === 'champion' ? 2 : k === 'spoon' ? 1 : 0);
  return [...awards].sort((a, b) => rank(a.key) - rank(b.key));
}

function Confetti({ width, height, t }: { width: number; height: number; t: number | null }) {
  const bits = useMemo(() => Array.from({ length: 46 }, (_, i) => ({
    x: ((i * 97) % 100) / 100, speed: 2600 + ((i * 53) % 9) * 260, off: (i * 389) % 4000,
    size: 5 + (i % 4) * 2, color: CONFETTI[i % CONFETTI.length], sway: 10 + (i % 5) * 6,
  })), []);
  if (t === null) return null;
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      {bits.map((b, i) => {
        const p = loop(t, b.speed, b.off);
        const x = b.x * width + Math.sin(p * Math.PI * 4 + i) * b.sway;
        const y = -20 + p * (height + 40);
        const w = b.size * (0.35 + 0.65 * Math.abs(Math.cos(p * Math.PI * 6 + i)));
        return <Rect key={i} x={x} y={y} width={w} height={b.size * 1.6} fill={b.color} opacity={0.9} rx={1} />;
      })}
    </Svg>
  );
}

function Spotlight({ width, height, color, t }: { width: number; height: number; color: string; t: number | null }) {
  const sway = t === null ? 0 : (pulse(loop(t, 5200)) - 0.5) * width * 0.12;
  const cx = width / 2 + sway;
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Defs>
        <LinearGradient id="anbeam" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.2} />
          <Stop offset="1" stopColor={color} stopOpacity={0.05} />
        </LinearGradient>
        <RadialGradient id="anpool" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={0.45} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Polygon points={`${width / 2 - 14},0 ${width / 2 + 14},0 ${cx + width * 0.42},${height * 0.62} ${cx - width * 0.42},${height * 0.62}`} fill="url(#anbeam)" />
      <Ellipse cx={cx} cy={height * 0.62} rx={width * 0.46} ry={46} fill="url(#anpool)" />
    </Svg>
  );
}

export function AwardsNight({ heading, group, awards, onClose }: {
  /** e.g. "2025/26 awards" */
  heading: string;
  group: string;
  awards: NightAward[];
  onClose: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const order = useMemo(() => runningOrder(awards), [awards]);
  const [i, setI] = useState(-1); // -1: the opening card; order.length: the full list
  const [shown, setShown] = useState(false); // the winner of award i is out
  const [share, setShare] = useState(false);
  const land = useRef(new Animated.Value(0)).current;
  const a = i >= 0 && i < order.length ? order[i] : null;
  const finale = a?.key === 'champion' && shown;
  const t = useClock(!!a);
  const party = useClock(finale);

  useEffect(() => {
    if (!a) return;
    setShown(false);
    land.setValue(0);
    const id = setTimeout(() => setShown(true), 1700);
    return () => clearTimeout(id);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (shown) Animated.spring(land, { toValue: 1, friction: 5, tension: 70, useNativeDriver: native }).start();
  }, [shown, land]);

  const next = () => {
    if (a && !shown) { setShown(true); return; }
    setI((n) => Math.min(n + 1, order.length));
  };
  const color = a?.color ?? c.gold;

  return (
    <Modal animationType="fade" visible onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#07060B' }} accessibilityViewIsModal>
        {a ? <Spotlight width={W} height={H} color={color} t={t} /> : null}
        {finale ? <Confetti width={W} height={H} t={party} /> : null}
        <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: space(5), paddingTop: space(6) }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.6, color: 'rgba(255,255,255,0.55)' }} numberOfLines={1}>
              {group.toUpperCase()}{a ? ` · ${i + 1} OF ${order.length}` : ''}
            </Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
              <Ionicons name="close" size={24} color="rgba(255,255,255,0.7)" />
            </Pressable>
          </View>

          {i === -1 ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: space(4) }}>
              <Ionicons name="trophy" size={64} color={c.gold} />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, letterSpacing: 2.4, color: c.gold }}>WELCOME TO</Text>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 40, lineHeight: 44, color: '#FFFFFF', textAlign: 'center' }} accessibilityRole="header">AWARDS NIGHT</Text>
              <Text style={{ fontFamily: font.body, fontSize: 16, lineHeight: 23, color: 'rgba(255,255,255,0.75)', textAlign: 'center' }}>
                {group}: {heading}. {order.length} award{order.length === 1 ? '' : 's'} to hand out, and the big one comes last.
              </Text>
            </View>
          ) : a ? (
            <Pressable onPress={next} style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: space(3) }} accessibilityRole="button" accessibilityLabel={shown ? `${a.title}: ${a.winners.join(' and ')}. Next` : `The award for ${a.title}. Reveal`}>
              <View style={{ width: 92, height: 92, borderRadius: 46, borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center', backgroundColor: `${color}22` }}>
                <Ionicons name={a.icon as never} size={42} color={color} />
              </View>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, letterSpacing: 2.4, color: 'rgba(255,255,255,0.6)' }}>THE AWARD FOR</Text>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 34, lineHeight: 38, color, textAlign: 'center' }}>{a.title.toUpperCase()}</Text>
              <Text style={{ fontFamily: font.body, fontSize: 14, color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>{a.blurb}</Text>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, letterSpacing: 2.4, color: 'rgba(255,255,255,0.6)', marginTop: space(4) }}>
                {shown ? (a.winners.length > 1 ? 'IS SHARED BY' : 'GOES TO') : 'GOES TO…'}
              </Text>
              <View style={{ minHeight: 120, alignItems: 'center', justifyContent: 'flex-start' }}>
                {shown ? (
                  <Animated.View style={{ alignItems: 'center', gap: space(2), opacity: land, transform: [{ scale: land.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }] }}>
                    <Text style={{ fontFamily: font.displayHeavy, fontSize: a.winners.length > 2 ? 28 : 40, lineHeight: a.winners.length > 2 ? 32 : 44, color: '#FFFFFF', textAlign: 'center' }} numberOfLines={3} adjustsFontSizeToFit>
                      {a.winners.join(' & ')}
                    </Text>
                    <View style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: `${color}33`, borderWidth: 1, borderColor: `${color}88` }}>
                      <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFFFFF' }}>{a.value}</Text>
                    </View>
                  </Animated.View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 10, paddingTop: space(4) }}>
                    {[0, 1, 2].map((k) => (
                      <View key={k} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color, opacity: t === null ? 0.6 : 0.25 + 0.75 * pulse(loop(t, 900, k * 300)) }} />
                    ))}
                  </View>
                )}
              </View>
            </Pressable>
          ) : (
            <View style={{ flex: 1, justifyContent: 'center', gap: space(3) }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 30, color: '#FFFFFF', textAlign: 'center' }} accessibilityRole="header">THE ROLL OF HONOUR</Text>
              <Text style={{ fontFamily: font.body, fontSize: 14, color: 'rgba(255,255,255,0.6)', textAlign: 'center', marginBottom: space(2) }}>{group} · {heading}</Text>
              {order.map((x) => (
                <View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(2), borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' }}>
                  <Ionicons name={x.icon as never} size={20} color={x.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.2, color: x.color }}>{x.title.toUpperCase()}</Text>
                    <Text style={{ fontFamily: font.displayHeavy, fontSize: 18, color: '#FFFFFF' }} numberOfLines={1}>{x.winners.join(' & ')}</Text>
                  </View>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: 'rgba(255,255,255,0.6)' }}>{x.value}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: space(2) }}>
            {i < order.length ? (
              <View style={{ flex: 1 }}>
                <Button variant="gold" title={i === -1 ? 'Start the show' : !shown ? 'Open the envelope' : i === order.length - 1 ? 'Roll of honour' : 'Next award'} onPress={next} />
              </View>
            ) : (
              <>
                <View style={{ flex: 1 }}><Button variant="secondary" icon="share-social-outline" title="Share" onPress={() => setShare(true)} /></View>
                <View style={{ flex: 1 }}><Button variant="gold" title="Done" onPress={onClose} /></View>
              </>
            )}
          </View>
        </View>
        {share ? (
          <ShareShot width={STORY_W} height={STORY_H} fileName={`${group}-awards`.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png'} accent={c.gold}
            text={`${group}: ${heading} on ${BRAND}. ${SITE}`} onClose={() => setShare(false)}
            render={() => <AwardsStory heading={heading} group={group} awards={order} />} />
        ) : null}
      </View>
    </Modal>
  );
}

/** The roll of honour as a story-sized picture. */
export function AwardsStory({ heading, group, awards }: { heading: string; group: string; awards: NightAward[] }) {
  return (
    <View style={{ width: STORY_W, height: STORY_H, overflow: 'hidden', backgroundColor: '#07060B' }}>
      <Svg width={STORY_W} height={STORY_H} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <RadialGradient id="asglow" cx="50%" cy="0%" r="80%">
            <Stop offset="0" stopColor="#F5C451" stopOpacity={0.35} />
            <Stop offset="1" stopColor="#07060B" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={STORY_W} height={STORY_H} fill="url(#asglow)" />
        <Circle cx={STORY_W - 30} cy={STORY_H - 60} r={120} fill="#F5C451" opacity={0.06} />
      </Svg>
      <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 22, justifyContent: 'space-between' }}>
        <View>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 14, color: '#FFFFFF', letterSpacing: 1.2 }}>{BRAND}</Text>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: '#F5C451', marginTop: 10, lineHeight: 31 }} numberOfLines={1} adjustsFontSizeToFit>AWARDS NIGHT</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: '#FFFFFF', marginTop: 4 }} numberOfLines={1}>{group} · {heading}</Text>
        </View>
        <View style={{ gap: 10 }}>
          {[...awards].reverse().slice(0, 7).map((x) => (
            <View key={x.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: `${x.color}26`, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={x.icon as never} size={16} color={x.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, letterSpacing: 1.2, color: x.color }} numberOfLines={1}>{x.title.toUpperCase()} · {x.value}</Text>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 17, color: '#FFFFFF' }} numberOfLines={1}>{x.winners.join(' & ')}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)', paddingTop: 12 }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: '#F5C451', letterSpacing: 1.6 }}>THINK YOU CAN BEAT US?</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFFFFF', marginTop: 2 }}>Play free at {SITE}</Text>
        </View>
      </View>
    </View>
  );
}

/**
 * "Watch the awards night" for a finished season, and the first time you open the group after
 * the season ends, it starts on its own (once per group and season, on this device).
 */
export function AwardsNightButton({ storageKey, heading, group, awards }: { storageKey: string; heading: string; group: string; awards: NightAward[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!awards.length) return;
    let live = true;
    AsyncStorage.getItem(storageKey).then((v) => {
      if (!live || v) return;
      setOpen(true);
      AsyncStorage.setItem(storageKey, '1').catch(() => {});
    }).catch(() => {});
    return () => { live = false; };
  }, [storageKey, awards.length]);
  if (!awards.length) return null;
  return (
    <>
      <Button variant="gold" icon="trophy-outline" title="Watch the awards night" onPress={() => setOpen(true)} />
      {open ? <AwardsNight heading={heading} group={group} awards={awards} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
