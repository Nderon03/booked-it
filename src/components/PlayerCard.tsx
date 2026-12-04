/**
 * The player card: what everyone sees when they open your profile. Your ring-gear colours as the
 * background, your emblem, your catchphrase, who you're a fan of, your level and the badges you
 * chose, framed in your level's colour. Drawn with SVG so it looks the same everywhere.
 */
import React, { useId, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BeltMark } from './Logo';
import { CardEffect, CardPattern } from './CardFx';
import { Belt, Mask, Medallion } from './Art';
import { frameFor, type Look } from '@/lib/cosmetics';
import { Morph } from './Morph';
import { TierFrame, tierFor, type Tier } from './TierFrame';
import { TierUp } from './TierUp';
import { Tilt } from './Tilt';
import type { Badge, LevelInfo } from '@/lib/progress';
import { c, font, radius, space } from '@/theme/tokens';

const TIER_COLOR = [c.faint, c.bronze, c.silver, c.gold, '#A88BFA'];
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');

/** A round badge for lists: their medallion (colours + emblem), ringed in their level's colour. */
export function PlayerAvatar({ name, look, level, size = 36 }: { name: string; look: Look; level: number; size?: number }) {
  return (
    <View accessibilityLabel={`${name}'s medallion`} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: frameFor(level), alignItems: 'center', justifyContent: 'center' }}>
      <Medallion look={look} label="" size={size - 4} ribbon={false} />
    </View>
  );
}

function Background({ look, width, height }: { look: Look; width: number; height: number }) {
  if (!look.color.cycle) return <View style={{ position: 'absolute', left: 0, top: 0 }}><Fill colors={look.color.colors} width={width} height={height} /></View>;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Morph pairs={look.color.cycle}>{(colors) => <Fill colors={colors} width={width} height={height} />}</Morph>
    </View>
  );
}

function Fill({ colors, width, height }: { colors: [string, string]; width: number; height: number }) {
  const id = useSvgId();
  const [a, b] = colors;
  return (
    <Svg width={width} height={height}>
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
  /** play the tier-up: the frame of this (old) tier breaks and the card's own slams on */
  tierUp?: Tier;
}

export function PlayerCard({ name, username, look, level, streak = 0, badges = [], width, tierUp }: PlayerCardProps) {
  const height = Math.round(width * 0.66);
  const ink = look.color.light ? '#0C0C10' : '#FFFFFF';
  const soft = look.color.light ? 'rgba(12,12,16,0.7)' : 'rgba(255,255,255,0.75)';
  const frame = frameFor(level.level);
  const emblemSize = Math.round(height * 0.3);
  // readable on any colours or arena
  const shadow = look.color.light ? { textShadowColor: 'rgba(255,255,255,0.55)', textShadowRadius: 6 } : { textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };
  // the belt is wide: it gets its own row so your name keeps its space on any screen
  const wide = look.art.key === 'belt';
  const pad = space(4);
  const artW = wide ? 0 : Math.round(emblemSize * 1.3);
  const nameRoom = width - pad * 2 - (wide ? 0 : artW + space(3));
  const oneLine = Math.min(32, width * 0.08, nameRoom / (Math.max(4, name.length) * 0.6));
  const twoLines = oneLine < 17;
  const nameSize = twoLines ? Math.max(15, Math.min(22, (nameRoom * 2) / (name.length * 0.6))) : oneLine;
  const draw = (lk: Look) => (wide ? <Belt look={lk} label={initials(name)} width={Math.round(Math.min(width * 0.5, height * 0.95))} />
    : lk.art.key === 'mask' ? <Mask look={lk} size={artW} />
    : <Medallion look={lk} label={initials(name)} size={artW} />);
  const art = look.color.cycle ? <Morph pairs={look.color.cycle}>{(colors) => draw({ ...look, color: { ...look.color, colors } })}</Morph> : draw(look);
  const tier = tierFor(level.level);
  const [swapped, setSwapped] = useState(!tierUp);
  const under = swapped ? tier : tierUp!;
  const who = (
    <View style={{ flex: wide ? undefined : 1, minWidth: 0 }}>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: nameSize, lineHeight: nameSize * 1.05, color: ink, textTransform: 'uppercase', ...shadow }} numberOfLines={twoLines ? 2 : 1}>{name}</Text>
      {username ? <Text style={{ fontFamily: font.body, fontSize: 12, color: soft, ...shadow }} numberOfLines={1}>@{username}</Text> : null}
      {look.title ? (
        <View style={{ alignSelf: 'flex-start', marginTop: 4, borderWidth: 1, borderColor: c.gold, backgroundColor: 'rgba(12,12,16,0.6)', paddingHorizontal: 6, paddingVertical: 1, transform: [{ skewX: '-12deg' }] }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 10, letterSpacing: 1, color: c.gold }} numberOfLines={1}>★ {look.title.name.toUpperCase()}</Text>
        </View>
      ) : null}
      {look.catchphrase && !((wide || twoLines) && width < 380) ? <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: ink, marginTop: 4, fontStyle: 'italic', ...shadow }} numberOfLines={wide ? 1 : 2}>“{look.catchphrase}”</Text> : null}
    </View>
  );
  return (
    <Tilt width={width} height={height} radius={radius.xl} tier={tier}>
    <View
      accessible
      accessibilityLabel={`${name}'s player card. Level ${level.level}, ${level.title}${look.catchphrase ? `. "${look.catchphrase}"` : ''}`}
      style={{ width, height, borderRadius: radius.xl, overflow: 'hidden' }}
    >
      <Background look={look} width={width} height={height} />
      <CardPattern look={look} width={width} height={height} />
      <CardEffect look={look} width={width} height={height} />
      <TierFrame tier={under} layer="under" width={width} height={height} radius={radius.xl} />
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

        {wide ? (
          <View style={{ gap: space(1) }}>
            {who}
            {art}
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
            {art}
            {who}
          </View>
        )}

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
      {tierUp ? null : <TierFrame tier={tier} layer="over" width={width} height={height} radius={radius.xl} />}
    </View>
    {tierUp ? <TierUp from={tierUp} to={tier} width={width} height={height} radius={radius.xl} onSwap={() => setSwapped(true)} /> : null}
    </Tilt>
  );
}

export { TIER_COLOR };
