/**
 * The art on a player card, drawn to look solid, each one carrying your EMBLEM:
 *  - medallion: a raised coin in your colours, the emblem embossed in the middle, your initials on a ribbon
 *  - mask: a luchador mask with shading and trim, the emblem on the forehead
 *  - belt: a title belt, the emblem set into the centre plate above your initials
 * SVG for the shapes, the emblem from the icon set laid on top, so it all stays sharp at any size.
 */
import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { materialFor, type Look } from '@/lib/cosmetics';

const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');
const SANS = 'Helvetica, Arial, sans-serif';
const glint = (cx: number, cy: number, r: number) => `M${cx} ${cy - r} L${cx + r * 0.22} ${cy - r * 0.22} L${cx + r} ${cy} L${cx + r * 0.22} ${cy + r * 0.22} L${cx} ${cy + r} L${cx - r * 0.22} ${cy + r * 0.22} L${cx - r} ${cy} L${cx - r * 0.22} ${cy - r * 0.22} Z`;
const GEMS = ['#FF4D6D', '#4DC3FF', '#5BFF9A', '#B07CFF'];
const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  }).join(' ');

/** The emblem, laid over an SVG at (x, y) in a box of `box` px, with a crisp dark edge. */
function EmblemOver({ icon, color, x, y, size }: { icon: string; color: string; x: number; y: number; size: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* one crisp icon with a tight dark edge (an offset copy as a shadow read as a blurry double) */}
      <Ionicons name={icon as never} size={size} color={color} style={{ textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 1.2, textShadowOffset: { width: 0, height: 0 } }} />
    </View>
  );
}

/** A raised coin: metal rim, your colours on the face, the emblem embossed, initials on a ribbon. */
export function Medallion({ look, label, size, ribbon = true }: { look: Look; label: string; size: number; ribbon?: boolean }) {
  const id = useSvgId();
  const [a, b] = look.color.colors;
  const acc = look.color.accent;
  const mat = materialFor(look.level ?? 1);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${label} medallion, ${look.emblem.name} emblem`}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={`rim${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={mat.metal[0]} /><Stop offset="0.5" stopColor={mat.metal[1]} /><Stop offset="1" stopColor={mat.metal[2]} /></LinearGradient>
          <RadialGradient id={`face${id}`} cx="40%" cy="35%" r="70%"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></RadialGradient>
          <RadialGradient id={`hl${id}`} cx="35%" cy="25%" r="55%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.45} /><Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} /></RadialGradient>
        </Defs>
        <Circle cx={51.5} cy={53} r={47} fill="#000" opacity={0.45} />
        <Circle cx={50} cy={50} r={47} fill={`url(#rim${id})`} />
        {/* notched edge */}
        {Array.from({ length: 36 }, (_, i) => {
          const ang = (i / 36) * Math.PI * 2;
          const gem = mat.gems && i % Math.round(36 / (mat.gems * 2)) === 0;
          return gem ? <Circle key={i} cx={50 + Math.cos(ang) * 43.5} cy={50 + Math.sin(ang) * 43.5} r={2.2} fill={mat.key === 'diamond' ? '#FFFFFF' : GEMS[i % 4]} stroke="#000" strokeOpacity={0.35} strokeWidth={0.5} />
            : <Circle key={i} cx={50 + Math.cos(ang) * 44} cy={50 + Math.sin(ang) * 44} r={1.1} fill={mat.metal[2]} opacity={0.55} />;
        })}
        <Circle cx={50} cy={50} r={38} fill={mat.metal[2]} />
        <Circle cx={50} cy={50} r={36} fill={`url(#face${id})`} />
        <Circle cx={50} cy={50} r={30} stroke={acc} strokeOpacity={0.5} strokeWidth={1.2} fill="none" />
        <Circle cx={50} cy={50} r={36} fill={`url(#hl${id})`} />
        {mat.sparkle ? <Path d={glint(28, 24, 6)} fill="#FFFFFF" opacity={0.95} /> : null}
        {/* ribbon with your initials */}
        {ribbon ? (
          <G>
            <Path d="M18 72 L82 72 L78 80 L82 88 L18 88 L22 80 Z" fill="#B3242B" />
            <Path d="M18 72 L82 72 L82 75 L18 75 Z" fill="#FFFFFF" opacity={0.2} />
            <SvgText x={50} y={84.5} fontFamily={SANS} fontSize={11} fontWeight="bold" fill="#FFFFFF" stroke="#000" strokeOpacity={0.5} strokeWidth={1.6} textAnchor="middle" letterSpacing={1}>{label}</SvgText>
            <SvgText x={50} y={84.5} fontFamily={SANS} fontSize={11} fontWeight="bold" fill="#FFFFFF" textAnchor="middle" letterSpacing={1}>{label}</SvgText>
          </G>
        ) : null}
      </Svg>
      <EmblemOver icon={look.emblem.icon} color={look.color.light ? '#14151B' : acc === a ? '#FFFFFF' : acc} x={size * 0.5} y={size * (ribbon ? 0.44 : 0.5)} size={size * (ribbon ? 0.34 : 0.42)} />
    </View>
  );
}

/** A luchador mask in your colours, shaded, with flames over the eyes and your emblem on the forehead. */
export function Mask({ look, size }: { look: Look; size: number }) {
  const id = useSvgId();
  const [a, b] = look.color.colors;
  const acc = look.color.accent;
  const mat = materialFor(look.level ?? 1);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`Mask in your colours, ${look.emblem.name} emblem`}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={`m${id}`} cx="42%" cy="35%" r="70%"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></RadialGradient>
          <RadialGradient id={`hl${id}`} cx="38%" cy="22%" r="45%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} /><Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} /></RadialGradient>
          <LinearGradient id={`dk${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0.5" stopColor="#000" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={0.45} /></LinearGradient>
          <LinearGradient id={`mt${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={mat.metal[0]} /><Stop offset="0.5" stopColor={mat.metal[1]} /><Stop offset="1" stopColor={mat.metal[2]} /></LinearGradient>
        </Defs>
        <Ellipse cx={51} cy={96} rx={26} ry={3} fill="#000" opacity={0.4} />
        <Path d="M50 4 C76 4 90 24 90 50 C90 76 72 95 50 95 C28 95 10 76 10 50 C10 24 24 4 50 4 Z" fill={`url(#m${id})`} />
        {/* the centre stripe and flames over the eyes */}
        <Path d="M50 4 C53 14 55 22 54 30 L46 30 C45 22 47 14 50 4 Z" fill={acc} />
        <Path d="M16 44 C24 26 40 28 46 40 C38 36 28 38 21 47 Z" fill={acc} />
        <Path d="M84 44 C76 26 60 28 54 40 C62 36 72 38 79 47 Z" fill={acc} />
        {/* eyes, nose, mouth */}
        <Path d="M23 50 C29 41 42 43 45 51 C40 58 29 58 23 50 Z" fill="#0C0C10" stroke={acc} strokeWidth={2.2} />
        <Path d="M77 50 C71 41 58 43 55 51 C60 58 71 58 77 50 Z" fill="#0C0C10" stroke={acc} strokeWidth={2.2} />
        <Path d="M50 54 L46 66 L54 66 Z" fill="#000" opacity={0.18} />
        <Ellipse cx={50} cy={77} rx={11} ry={6.5} fill="#0C0C10" stroke={acc} strokeWidth={2.2} />
        {/* sequin trim in your level's metal */}
        <Path d="M10 50 C10 76 28 95 50 95 C72 95 90 76 90 50" stroke={`url(#mt${id})`} strokeWidth={mat.key === 'brass' ? 2 : 3} fill="none" />
        <Path d="M50 4 C76 4 90 24 90 50 C90 76 72 95 50 95 C28 95 10 76 10 50 C10 24 24 4 50 4 Z" fill={`url(#dk${id})`} />
        <Path d="M50 4 C76 4 90 24 90 50 C90 76 72 95 50 95 C28 95 10 76 10 50 C10 24 24 4 50 4 Z" fill={`url(#hl${id})`} />
        {/* laces */}
        {[0, 1, 2].map((i) => <Path key={i} d={`M44 ${88 + i * 2.5} L56 ${88 + i * 2.5}`} stroke={acc} strokeWidth={1.2} opacity={0.8} />)}
        {/* a plate for the emblem */}
        <Circle cx={50} cy={22} r={13} fill="#0C0C10" opacity={0.55} stroke={`url(#mt${id})`} strokeWidth={2} />
        {Array.from({ length: mat.gems }, (_, i) => {
          const ang = Math.PI * (1.15 + (i / Math.max(1, mat.gems - 1)) * 0.7);
          return <Circle key={i} cx={50 + Math.cos(ang) * 30} cy={46 + Math.sin(ang) * 26} r={1.7} fill={mat.key === 'diamond' ? '#FFFFFF' : GEMS[i % 4]} stroke="#000" strokeOpacity={0.35} strokeWidth={0.4} />;
        })}
        {mat.sparkle ? <Path d={glint(30, 18, 5)} fill="#FFFFFF" opacity={0.95} /> : null}
      </Svg>
      <EmblemOver icon={look.emblem.icon} color={acc} x={size * 0.5} y={size * 0.22} size={size * 0.2} />
    </View>
  );
}

/** A title belt: metal plates, the emblem set into the centre plate, your initials, strap in your colour. */
export function Belt({ look, label, width }: { look: Look; label: string; width: number }) {
  const id = useSvgId();
  const mat = materialFor(look.level ?? 1);
  // a rookie's belt is plain brown leather; from bronze up the strap takes your colours
  const strap = mat.leather ? '#4A2E1A' : look.color.colors[0] === '#2A2B33' ? '#141418' : look.color.colors[1];
  const height = width * 0.42;
  return (
    <View style={{ width, height }} accessibilityLabel={`Your title belt, ${look.emblem.name} emblem`}>
      <Svg width={width} height={height} viewBox="0 0 240 100">
        <Defs>
          <LinearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={mat.metal[0]} /><Stop offset="0.4" stopColor={mat.metal[1]} /><Stop offset="1" stopColor={mat.metal[2]} /></LinearGradient>
          <LinearGradient id={`st${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.18} /><Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={0.4} /></LinearGradient>
          <RadialGradient id={`gem${id}`} cx="40%" cy="35%" r="70%"><Stop offset="0" stopColor={look.color.colors[0]} /><Stop offset="1" stopColor={look.color.colors[1]} /></RadialGradient>
          <LinearGradient id={`hl${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} /><Stop offset="0.3" stopColor="#FFFFFF" stopOpacity={0} /></LinearGradient>
        </Defs>
        <Ellipse cx={120} cy={95} rx={110} ry={4} fill="#000" opacity={0.4} />
        {/* strap */}
        <Rect x={0} y={34} width={240} height={32} rx={10} fill={strap} />
        <Rect x={0} y={34} width={240} height={32} rx={10} fill={`url(#st${id})`} />
        {Array.from({ length: 22 }, (_, i) => <Circle key={i} cx={8 + i * 11} cy={39} r={0.9} fill="#FFFFFF" opacity={0.35} />)}
        {Array.from({ length: 22 }, (_, i) => <Circle key={`b${i}`} cx={8 + i * 11} cy={61} r={0.9} fill="#FFFFFF" opacity={0.35} />)}
        {/* side plates */}
        {[28, 212].map((cx) => (
          <G key={cx}>
            <Rect x={cx - 19} y={29} width={38} height={42} rx={8} fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={1.5} />
            <Polygon points={star(cx, 50, 10)} fill={mat.metal[2]} opacity={0.75} />
            <Rect x={cx - 19} y={29} width={38} height={42} rx={8} fill={`url(#hl${id})`} />
          </G>
        ))}
        {/* centre plate */}
        <Path d="M78 6 L162 6 L186 30 L186 70 L162 94 L78 94 L54 70 L54 30 Z" fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={2} />
        <Path d="M85 14 L155 14 L176 34 L176 66 L155 86 L85 86 L64 66 L64 34 Z" fill="none" stroke={mat.metal[2]} strokeWidth={1.2} opacity={0.7} />
        <Circle cx={120} cy={38} r={17} fill={mat.metal[2]} />
        <Circle cx={120} cy={38} r={15} fill={`url(#gem${id})`} />
        <Rect x={86} y={58} width={68} height={20} rx={3} fill={mat.metal[2]} opacity={0.28} />
        <SvgText x={120} y={73.5} fontFamily={SANS} fontSize={16} fontWeight="bold" fill={mat.ink} textAnchor="middle" letterSpacing={1}>{label}</SvgText>
        {/* gems around the centre plate, diamonds at the top level */}
        {Array.from({ length: mat.gems }, (_, i) => {
          const pts = [[72, 30], [168, 30], [72, 70], [168, 70], [96, 12], [144, 12], [96, 88], [144, 88]];
          const [x, y] = pts[i];
          return <Circle key={i} cx={x} cy={y} r={3.2} fill={mat.key === 'diamond' ? '#FFFFFF' : GEMS[i % 4]} stroke="#000" strokeOpacity={0.35} strokeWidth={0.6} />;
        })}
        {mat.key === 'diamond' || mat.key === 'jewelled' ? [28, 212].map((cx) => <Circle key={cx} cx={cx} cy={50} r={4} fill={mat.key === 'diamond' ? '#FFFFFF' : '#FF4D6D'} stroke="#000" strokeOpacity={0.3} strokeWidth={0.6} />) : null}
        {mat.sparkle ? [[84, 20, 7], [176, 36, 5], [60, 64, 4]].map(([x, y, r]) => <Path key={`${x}${y}`} d={glint(x, y, r)} fill="#FFFFFF" opacity={0.95} />) : null}
        <Path d="M78 6 L162 6 L186 30 L186 70 L162 94 L78 94 L54 70 L54 30 Z" fill={`url(#hl${id})`} />
      </Svg>
      <EmblemOver icon={look.emblem.icon} color={look.color.accent} x={width * 0.5} y={height * 0.38} size={height * 0.24} />
    </View>
  );
}
