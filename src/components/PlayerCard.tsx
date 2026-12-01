/**
 * The player card: what everyone sees when they open your profile. Your ring-gear colours as the
 * background, your emblem, your catchphrase, who you're a fan of, your level and the badges you
 * chose, framed in your level's colour. Drawn with SVG so it looks the same everywhere.
 */
import React, { useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BeltMark } from './Logo';
import { Belt, CardEffect, CardPattern, Mask } from './CardFx';
import { frameFor, type Look } from '@/lib/cosmetics';
import type { Badge, LevelInfo } from '@/lib/progress';
import { c, font, radius, space } from '@/theme/tokens';

const TIER_COLOR = [c.faint, c.bronze, c.silver, c.gold, '#A88BFA'];
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');

/** A round badge in their colours with their emblem — for lists. */
export function PlayerAvatar({ name, look, level, size = 36 }: { name: string; look: Look; level: number; size?: number }) {
  const [a, b] = look.color.colors;
  return (
    <View accessibilityLabel={`${name}'s emblem`} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: frameFor(level), overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: b }}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size / 2, backgroundColor: a, opacity: 0.9 }} />
      <Ionicons name={look.emblem.icon as never} size={size * 0.5} color={look.color.accent} />
    </View>
  );
}

function Background({ look, width, height }: { look: Look; width: number; height: number }) {
  const id = useSvgId();
  const [a, b] = look.color.colors;
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#bg${id})`} />
    </Svg>
  );
}

export interface PlayerCardProps {
  name: string;
  username?: string | null;
  look: Look;
  level: LevelInfo;
  streak?: number;
  badges?: Badge[];
  width: number;
}

export function PlayerCard({ name, username, look, level, streak = 0, badges = [], width }: PlayerCardProps) {
  const height = Math.round(width * 0.62);
  const ink = look.color.light ? '#0C0C10' : '#FFFFFF';
  const soft = look.color.light ? 'rgba(12,12,16,0.7)' : 'rgba(255,255,255,0.75)';
  const frame = frameFor(level.level);
  const emblemSize = Math.round(height * 0.3);
  return (
    <View
      accessible
      accessibilityLabel={`${name}'s player card. Level ${level.level}, ${level.title}${look.catchphrase ? `. "${look.catchphrase}"` : ''}`}
      style={{ width, height, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 3, borderColor: frame }}
    >
      <Background look={look} width={width} height={height} />
      <CardPattern look={look} width={width} height={height} />
      <CardEffect look={look} width={width} height={height} />
      {/* the emblem, big and faded on the side */}
      <View style={{ position: 'absolute', right: -height * 0.08, bottom: -height * 0.1, opacity: 0.14 }}>
        <Ionicons name={look.emblem.icon as never} size={height * 0.75} color={ink} />
      </View>
      <View style={{ flex: 1, padding: space(4), justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <BeltMark size={22} />
            <View style={{ backgroundColor: frame, paddingHorizontal: 8, paddingVertical: 2, transform: [{ skewX: '-12deg' }] }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, letterSpacing: 1, color: level.level <= 2 ? '#FFFFFF' : c.onGold }}>
                LVL {level.level} · {level.title.toUpperCase()}
              </Text>
            </View>
          </View>
          {streak >= 2 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: c.primary, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Ionicons name="flame" size={12} color="#fff" />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: '#fff' }}>{streak} wk</Text>
            </View>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          {look.art.key === 'belt' ? <Belt look={look} label={initials(name)} width={Math.round(width * 0.4)} />
            : look.art.key === 'mask' ? <Mask look={look} size={Math.round(emblemSize * 1.15)} />
            : (
              <View style={{ width: emblemSize, height: emblemSize, borderRadius: emblemSize / 2, backgroundColor: 'rgba(12,12,16,0.55)', borderWidth: 2, borderColor: look.color.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: emblemSize * 0.42, color: look.color.light ? look.color.colors[0] : look.color.accent }}>{initials(name)}</Text>
              </View>
            )}
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: Math.min(32, width * 0.08), color: ink, textTransform: 'uppercase' }} numberOfLines={1}>{name}</Text>
            {username ? <Text style={{ fontFamily: font.body, fontSize: 12, color: soft }} numberOfLines={1}>@{username}</Text> : null}
            {look.title ? (
              <View style={{ alignSelf: 'flex-start', marginTop: 4, borderWidth: 1, borderColor: c.gold, backgroundColor: 'rgba(12,12,16,0.6)', paddingHorizontal: 6, paddingVertical: 1, transform: [{ skewX: '-12deg' }] }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 10, letterSpacing: 1, color: c.gold }}>★ {look.title.name.toUpperCase()}</Text>
              </View>
            ) : null}
            {look.catchphrase ? <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: ink, marginTop: 4, fontStyle: 'italic' }} numberOfLines={2}>“{look.catchphrase}”</Text> : null}
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space(2) }}>
          <View style={{ flexDirection: 'row', gap: 6, flexShrink: 0 }}>
            {badges.map((bd) => (
              <View key={bd.key} accessibilityLabel={`${bd.name}, ${bd.tierName}`} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(12,12,16,0.6)', borderWidth: 1.5, borderColor: TIER_COLOR[bd.tier], alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={bd.icon as never} size={14} color={TIER_COLOR[bd.tier]} />
              </View>
            ))}
          </View>
          {look.favWrestler ? (
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 0.6, color: soft, textTransform: 'uppercase', flexShrink: 1, textAlign: 'right' }} numberOfLines={1}>Fan of {look.favWrestler}</Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export { TIER_COLOR };
