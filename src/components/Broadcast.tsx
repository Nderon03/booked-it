/**
 * WWE-broadcast graphics built from plain shapes (no logos, no likenesses):
 *  - TaleOfTape: the match banner — red corner vs blue corner, slashed down the middle, VS medallion.
 *  - PosterBackdrop: diagonal light streaks behind an event poster, in the show's brand colour.
 *  - GoldPlate: a title-belt nameplate for championship matches.
 */
import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { c, font } from '@/theme/tokens';

export function TaleOfTape({ left, right, picked = null, height = 92 }: { left: string; right: string; picked?: 0 | 1 | null; height?: number }) {
  const size = (t: string) => (t.length > 22 ? 17 : t.length > 14 ? 21 : 26);
  return (
    <View style={{ height, borderRadius: 6, overflow: 'hidden', backgroundColor: '#0B0C10', borderWidth: 1, borderColor: c.border }}>
      <Svg width="100%" height="100%" viewBox="0 0 400 92" preserveAspectRatio="none" style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="red" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={c.primary} stopOpacity="0.95" />
            <Stop offset="1" stopColor={c.primary} stopOpacity="0.25" />
          </LinearGradient>
          <LinearGradient id="blue" x1="1" y1="0" x2="0" y2="0">
            <Stop offset="0" stopColor={c.smackdown} stopOpacity="0.95" />
            <Stop offset="1" stopColor={c.smackdown} stopOpacity="0.25" />
          </LinearGradient>
          <LinearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.12" />
            <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Polygon points="0,0 222,0 178,92 0,92" fill="url(#red)" />
        <Polygon points="230,0 400,0 400,92 186,92" fill="url(#blue)" />
        <Polygon points="222,0 230,0 186,92 178,92" fill="#0B0C10" />
        <Rect x="0" y="0" width="400" height="92" fill="url(#sheen)" />
      </Svg>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
        <View style={{ flex: 1, opacity: picked === 1 ? 0.4 : 1 }}>
        <Text numberOfLines={2} style={{ fontFamily: font.displayHeavy, fontSize: size(left), lineHeight: size(left) + 2, color: '#fff', textTransform: 'uppercase', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6, transform: [{ skewX: '-6deg' }] }}>{left}</Text>
        {picked === 0 ? <PickTag /> : null}
        </View>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#0B0C10', borderWidth: 2, borderColor: c.gold, alignItems: 'center', justifyContent: 'center', marginHorizontal: 6 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 17, color: c.gold, letterSpacing: 0.5 }}>VS</Text>
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end', opacity: picked === 0 ? 0.4 : 1 }}>
        <Text numberOfLines={2} style={{ textAlign: 'right', fontFamily: font.displayHeavy, fontSize: size(right), lineHeight: size(right) + 2, color: '#fff', textTransform: 'uppercase', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6, transform: [{ skewX: '-6deg' }] }}>{right}</Text>
        {picked === 1 ? <PickTag end /> : null}
        </View>
      </View>
    </View>
  );
}

/** "Your pick" tag under a name on the match banner. */
function PickTag({ end = false }: { end?: boolean }) {
  return (
    <View style={{ marginTop: 4, alignSelf: end ? 'flex-end' : 'flex-start', backgroundColor: c.gold, paddingHorizontal: 6, paddingVertical: 1, transform: [{ skewX: '-12deg' }] }}>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 11, letterSpacing: 1, color: c.onGold, transform: [{ skewX: '12deg' }] }}>✓ YOUR PICK</Text>
    </View>
  );
}

/** Diagonal light streaks + a colour wash in the show's brand colour, behind a poster card. */
export function PosterBackdrop({ color, style }: { color: string; style?: ViewStyle }) {
  // gradient ids must be unique per instance on web (each poster can have its own colour)
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 400" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`wash${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity="0.32" />
            <Stop offset="0.6" stopColor={color} stopOpacity="0.04" />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id={`streak${id}`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
            <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.07" />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="400" fill={`url(#wash${id})`} />
        <Polygon points="250,0 300,0 120,400 70,400" fill={`url(#streak${id})`} />
        <Polygon points="330,0 350,0 170,400 150,400" fill={`url(#streak${id})`} />
        <Polygon points="380,0 400,0 400,40 362,40" fill={color} opacity={0.5} />
      </Svg>
    </View>
  );
}

/** A title-belt nameplate: gold, bevelled, small caps text. */
export function GoldPlate({ label }: { label: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 3, overflow: 'hidden', borderWidth: 1, borderColor: '#B98A1E' }}>
      <Svg width="100%" height="100%" style={{ position: 'absolute' }} viewBox="0 0 100 20" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFE39A" />
            <Stop offset="0.5" stopColor={c.gold} />
            <Stop offset="1" stopColor="#B98A1E" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="20" fill="url(#gold)" />
      </Svg>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 12.5, letterSpacing: 1, color: c.onGold, textTransform: 'uppercase', paddingHorizontal: 8, paddingVertical: 2 }}>★ {label}</Text>
    </View>
  );
}
