import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RUNGS } from '@/lib/progress';
import { c } from '@/theme/tokens';

/**
 * XP progress as a ladder: rungs light up gold as you climb; the briefcase hangs at the top.
 * Climb every rung and you grab it — that's the next level.
 */
export function Ladder({ rungs, height = 168, width = 64 }: { rungs: number; height?: number; width?: number }) {
  const gap = (height - 34) / RUNGS;
  return (
    <View style={{ width: width + 16, height, alignItems: 'center' }} accessibilityLabel={`${rungs} of ${RUNGS} rungs climbed`}>
      {/* the briefcase, hanging above the ring */}
      <View style={{ width: 2, height: 8, backgroundColor: c.faint }} />
      <View style={{ width: 30, height: 24, borderRadius: 5, backgroundColor: rungs >= RUNGS ? c.gold : c.goldSoft, borderWidth: 1.5, borderColor: c.gold, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="briefcase" size={14} color={rungs >= RUNGS ? c.onGold : c.gold} />
      </View>
      {/* rails + rungs, slightly splayed like a real ladder */}
      <View style={{ flex: 1, width, marginTop: 2 }}>
        <View style={{ position: 'absolute', left: 6, top: 0, bottom: 0, width: 4, borderRadius: 2, backgroundColor: c.raised, transform: [{ rotate: '-3deg' }] }} />
        <View style={{ position: 'absolute', right: 6, top: 0, bottom: 0, width: 4, borderRadius: 2, backgroundColor: c.raised, transform: [{ rotate: '3deg' }] }} />
        {Array.from({ length: RUNGS }).map((_, i) => {
          const fromBottom = i + 1;
          const lit = fromBottom <= rungs;
          const inset = 8 + (RUNGS - fromBottom) * 0.9; // narrower towards the top
          return (
            <View
              key={i}
              style={{ position: 'absolute', left: inset, right: inset, bottom: 6 + i * gap, height: 5, borderRadius: 3, backgroundColor: lit ? c.gold : c.surfaceAlt, borderWidth: lit ? 0 : 1, borderColor: c.borderStrong }}
            />
          );
        })}
      </View>
    </View>
  );
}

/** The same ladder lying flat — a compact progress bar made of rungs. */
export function LadderBar({ rungs, height = 14 }: { rungs: number; height?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ flex: 1, height, justifyContent: 'space-between' }}>
        <View style={{ height: 2, borderRadius: 1, backgroundColor: c.raised }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 }}>
          {Array.from({ length: RUNGS }).map((_, i) => (
            <View key={i} style={{ width: `${100 / RUNGS - 3}%`, height: '100%', borderRadius: 3, backgroundColor: i < rungs ? c.gold : c.surfaceAlt, borderWidth: i < rungs ? 0 : 1, borderColor: c.borderStrong }} />
          ))}
        </View>
        <View style={{ height: 2, borderRadius: 1, backgroundColor: c.raised }} />
      </View>
      <Ionicons name="briefcase" size={height + 2} color={rungs >= RUNGS ? c.gold : c.faint} />
    </View>
  );
}
