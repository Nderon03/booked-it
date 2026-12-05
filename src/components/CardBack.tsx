/**
 * The back of a card: tap the card and it flips over to show the numbers behind it (level, how
 * far to the next one, and a few stats), in the same frame as the front.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { TierFrame, TIER_NAME, type Tier } from './TierFrame';
import { font } from '@/theme/tokens';

const native = Platform.OS !== 'web';

export interface BackStat { label: string; value: string }

export function CardBack({ width, height, radius, tier, colors, name, username, levelLine, progress, toNext, stats }: {
  width: number; height: number; radius: number; tier: Tier; colors: [string, string];
  name: string; username: string;
  /** e.g. "LEVEL 7 · EUROPEAN NIGHTS" */
  levelLine: string;
  /** 0 to 1 through this level */
  progress: number;
  /** e.g. "140 XP to Title Contender" */
  toNext: string;
  stats: BackStat[];
}) {
  const id = useRef(`cb${Math.random().toString(36).slice(2, 8)}`).current;
  const pad = Math.max(14, width * 0.065);
  const big = Math.min(26, width * 0.062);
  return (
    <View style={{ width, height, borderRadius: radius, overflow: 'hidden', backgroundColor: '#0B0410' }} accessible accessibilityLabel={`Back of ${name}'s card. ${levelLine}. ${stats.map((s) => `${s.label} ${s.value}`).join(', ')}`}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors[1]} />
            <Stop offset="1" stopColor="#05020A" />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill={`url(#${id})`} />
        <Rect width={width} height={height} fill={colors[0]} opacity={0.12} />
      </Svg>
      <TierFrame tier={tier} layer="under" width={width} height={height} radius={radius} />
      <View style={{ flex: 1, paddingHorizontal: pad, paddingVertical: height * 0.075, gap: height * 0.03 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: big, color: '#FFFFFF' }} numberOfLines={1}>{name} <Text style={{ fontFamily: font.bodySemi, fontSize: Math.max(11, big * 0.45), color: 'rgba(255,255,255,0.6)' }}>@{username}</Text></Text>
          </View>
          <Text style={{ fontFamily: font.bodySemi, fontSize: Math.max(11, big * 0.4), letterSpacing: 1.5, color: '#F5C542' }}>{TIER_NAME[tier].toUpperCase()}</Text>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: Math.max(11, big * 0.46), letterSpacing: width < 320 ? 0.1 : 0.8, color: '#FFFFFF' }} numberOfLines={2}>{levelLine}</Text>
          <View style={{ height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(Math.max(0.03, Math.min(1, progress)) * 100)}%`, height: '100%', borderRadius: 4, backgroundColor: '#F5C542' }} />
          </View>
          <Text style={{ fontFamily: font.bodySemi, fontSize: Math.max(11, big * 0.4), color: 'rgba(255,255,255,0.6)' }} numberOfLines={1}>{toNext}</Text>
        </View>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-end', rowGap: 5, columnGap: 6 }}>
          {stats.slice(0, 6).map((s) => (
            <View key={s.label} style={{ width: (width - pad * 2 - 12) / 3, paddingVertical: 3, paddingHorizontal: 6, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: big * 0.7, color: '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit>{s.value}</Text>
              <Text style={{ fontFamily: font.bodySemi, fontSize: Math.max(11, big * 0.34), letterSpacing: 0.8, color: 'rgba(255,255,255,0.6)' }} numberOfLines={1}>{s.label.toUpperCase()}</Text>
            </View>
          ))}
        </View>
      </View>
      <TierFrame tier={tier} layer="over" width={width} height={height} radius={radius} still />
    </View>
  );
}

/** Tap to turn the card over. With reduced motion it just swaps sides. */
export function Flip({ width, height, front, back, label }: { width: number; height: number; front: React.ReactNode; back: React.ReactNode; label: string }) {
  const [over, setOver] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled?.().then((v) => setReduced(!!v)).catch(() => {}); }, []);
  const v = useRef(new Animated.Value(0)).current;
  const turn = () => {
    const to = over ? 0 : 1;
    setOver(!over);
    if (reduced) v.setValue(to);
    else Animated.spring(v, { toValue: to, friction: 8, tension: 45, useNativeDriver: native }).start();
  };
  const face = (from: number) => ({
    position: 'absolute' as const, left: 0, top: 0, width, height, backfaceVisibility: 'hidden' as const,
    // swap at the halfway point too, in case a browser ignores backface-visibility
    opacity: v.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: from ? [0, 0, 1, 1] : [1, 1, 0, 0] }),
    transform: [{ perspective: 1200 }, { rotateY: v.interpolate({ inputRange: [0, 1], outputRange: from ? ['180deg', '360deg'] : ['0deg', '180deg'] }) }],
  });
  return (
    <Pressable onPress={turn} accessibilityRole="button" accessibilityLabel={over ? `${label}, back. Tap to see the front` : `${label}. Tap to see the back`} style={{ width, height }}>
      <Animated.View style={face(0)} pointerEvents={over ? 'none' : 'auto'}>{front}</Animated.View>
      <Animated.View style={face(1)} pointerEvents={over ? 'auto' : 'none'}>{back}</Animated.View>
    </Pressable>
  );
}
