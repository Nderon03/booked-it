/**
 * A ring round someone's badge in lists and tables, so rarer cards look rarer at a glance:
 * nothing for rookies, plain metal for bronze and silver, a glow from gold up, and a slow pulse
 * with a little gem for platinum, diamond and legend.
 */
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, View } from 'react-native';
import type { Tier } from './TierFrame';

const native = Platform.OS !== 'web';
export const TIER_RING: Record<Tier, string> = {
  rookie: 'transparent', bronze: '#D2925A', silver: '#DCE3EE', gold: '#F5C542', platinum: '#8FE9FF', diamond: '#CFE6FF', legend: '#FFD966',
};
const RANK: Record<Tier, number> = { rookie: 0, bronze: 1, silver: 2, gold: 3, platinum: 4, diamond: 5, legend: 6 };

export function TierRing({ tier, size, children }: { tier: Tier | undefined; size: number; children: React.ReactNode }) {
  const t = tier ?? 'rookie';
  const rank = RANK[t];
  const color = TIER_RING[t];
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (rank < 4) return;
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((r) => r).catch(() => false).then((reduced) => {
      if (!live || reduced) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: native }),
        Animated.timing(pulse, { toValue: 0, duration: 1400, useNativeDriver: native }),
      ]));
      loop.start();
    });
    return () => { live = false; loop?.stop(); };
  }, [rank, pulse]);

  if (rank === 0) return <View style={{ width: size + 6, height: size + 6, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
  const outer = size + 6;
  const glow = rank >= 3;
  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${t} card`}>
      {glow ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', width: outer, height: outer, borderRadius: outer / 2, backgroundColor: color,
            shadowColor: color, shadowOpacity: 0.9, shadowRadius: rank >= 5 ? 9 : 6, shadowOffset: { width: 0, height: 0 },
            opacity: rank >= 4 ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.75] }) : 0.4,
          }}
        />
      ) : null}
      <View style={{ position: 'absolute', width: outer, height: outer, borderRadius: outer / 2, borderWidth: rank >= 5 ? 2.5 : 2, borderColor: color }} />
      {rank === 6 ? <View style={{ position: 'absolute', width: outer - 4, height: outer - 4, borderRadius: outer / 2, borderWidth: 1, borderColor: '#FFFFFF', opacity: 0.6 }} /> : null}
      {children}
      {rank >= 4 ? (
        <View style={{ position: 'absolute', right: -1, bottom: -1, width: Math.max(11, size * 0.32), height: Math.max(11, size * 0.32), transform: [{ rotate: '45deg' }], backgroundColor: color, borderWidth: 1.5, borderColor: '#0B0410', borderRadius: 2 }} />
      ) : null}
    </View>
  );
}

/** A small gem for rows with no badge to ring: metal for bronze and silver, glowing from gold up. */
export function TierPip({ tier, size = 9 }: { tier: Tier | undefined; size?: number }) {
  const t = tier ?? 'rookie';
  const rank = RANK[t];
  if (!rank) return null;
  const color = TIER_RING[t];
  return (
    <View accessibilityLabel={`${t} card`} style={{
      width: size, height: size, transform: [{ rotate: '45deg' }], borderRadius: 2, backgroundColor: color,
      borderWidth: rank >= 5 ? 1.5 : 0, borderColor: '#FFFFFF',
      shadowColor: color, shadowOpacity: rank >= 3 ? 0.95 : 0, shadowRadius: rank >= 4 ? 6 : 4, shadowOffset: { width: 0, height: 0 },
    }} />
  );
}
