/**
 * A premium live event's backdrop, in its own colours. WrestleMania gets the full show (starburst,
 * sparkles, animated shine and fireworks); the rest of the big four get light beams and a shine;
 * every other PLE gets its colours and streaks. Movement stops when the phone asks for less motion.
 */
import React, { useId, useState } from 'react';
import { View, type ViewStyle } from 'react-native';
import { scheme } from '@/theme/tokens';
import Svg, { Circle, Defs, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { EventTheme } from '@/lib/eventTheme';
import { Burst, Shimmer, useReducedMotion } from './CardFx';

export function EventBackdrop({ theme, style }: { theme: EventTheme; style?: ViewStyle }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [size, setSize] = useState({ w: 0, h: 0 });
  const reduced = useReducedMotion();
  const [a, b] = theme.colors;
  const { w, h } = size;
  return (
    <View pointerEvents="none" onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', opacity: scheme === 'light' ? 0.2 : 1 }, style]}>
      {w ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={a} stopOpacity={theme.prestige === 'ple' ? 0.55 : 0.85} />
              <Stop offset="1" stopColor={b} stopOpacity={1} />
            </LinearGradient>
            <RadialGradient id={`glow${id}`} cx="50%" cy="0%" r="80%">
              <Stop offset="0" stopColor={theme.accent} stopOpacity={0.45} />
              <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
            </RadialGradient>
            <LinearGradient id={`shade${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={b} stopOpacity={0} />
              <Stop offset="1" stopColor={b} stopOpacity={0.55} />
            </LinearGradient>
            <LinearGradient id={`beam${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={theme.accent} stopOpacity={0.35} />
              <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#bg${id})`} />

          {theme.prestige === 'mega' ? (
            <>
              {/* a starburst from the top, like stadium lights over the grandest stage */}
              {Array.from({ length: 14 }, (_, i) => {
                const ang = (-80 + (i / 13) * 160) * (Math.PI / 180);
                const len = Math.hypot(w, h) * 1.1;
                const x2 = w / 2 + Math.sin(ang) * len;
                const y2 = Math.cos(ang) * len;
                const spread = 0.035;
                return <Polygon key={i} points={`${w / 2},-4 ${w / 2 + Math.sin(ang - spread) * len},${Math.cos(ang - spread) * len} ${x2 + Math.sin(ang + spread) * 1},${y2}`} fill={theme.accent} opacity={i % 2 ? 0.08 : 0.14} />;
              })}
              <Rect x={0} y={0} width={w} height={h} fill={`url(#glow${id})`} />
              {Array.from({ length: 18 }, (_, i) => {
                const r = Math.sin(i * 12.9898) * 43758.5453;
                const f = r - Math.floor(r);
                const r2 = Math.sin(i * 78.233) * 43758.5453;
                const g = r2 - Math.floor(r2);
                return <Circle key={i} cx={w * f} cy={h * g} r={1 + (i % 3) * 0.6} fill="#FFFFFF" opacity={0.5} />;
              })}
            </>
          ) : theme.prestige === 'major' ? (
            <>
              {[0.2, 0.5, 0.8].map((x, i) => (
                <Polygon key={x} points={`${w * x - 5},0 ${w * x + 5},0 ${w * (x + (i - 1) * 0.1) + w * 0.18},${h} ${w * (x + (i - 1) * 0.1) - w * 0.18},${h}`} fill={`url(#beam${id})`} />
              ))}
              <Rect x={0} y={0} width={w} height={h} fill={`url(#glow${id})`} opacity={0.6} />
            </>
          ) : (
            <>
              <Polygon points={`${w * 0.62},0 ${w * 0.75},0 ${w * 0.3},${h} ${w * 0.17},${h}`} fill="#FFFFFF" opacity={0.05} />
              <Polygon points={`${w * 0.82},0 ${w * 0.87},0 ${w * 0.42},${h} ${w * 0.37},${h}`} fill="#FFFFFF" opacity={0.05} />
            </>
          )}
          {/* keep the bottom dark enough for text */}
          <Rect x={0} y={h * 0.35} width={w} height={h * 0.65} fill={`url(#shade${id})`} />
        </Svg>
      ) : null}
      {w && !reduced && theme.prestige !== 'ple' ? <Shimmer width={w} height={h} /> : null}
      {w && !reduced && theme.prestige === 'mega' ? [0, 1, 2].map((i) => <Burst key={i} i={i} width={w} height={h * 0.6} />) : null}
    </View>
  );
}
