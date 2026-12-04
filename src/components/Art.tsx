/**
 * The art on a player card, drawn to look solid, each one carrying your EMBLEM:
 *  - medallion: a raised coin in your colours, the emblem embossed in the middle, your initials on a ribbon
 *  - mask: a luchador mask with shading and trim, the emblem on the forehead
 *  - belt: a title belt, the emblem set into the centre plate above your initials
 * SVG for the shapes, the emblem from the icon set laid on top, so it all stays sharp at any size.
 */
import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BELTS, MASKS, materialFor, type Look } from '@/lib/cosmetics';
import { blip, loop, pulse, useClock } from './useClock';

const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');
const SANS = 'Helvetica, Arial, sans-serif';
const lum = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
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
export function Medallion({ look, label, size, ribbon = true, t: fixed }: { look: Look; label: string; size: number; ribbon?: boolean; t?: number | null }) {
  const id = useSvgId();
  const t = useArtTime(size, fixed);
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
          <ClipPath id={`cf${id}`}><Circle cx={50} cy={50} r={47} /></ClipPath>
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
        {(look.level ?? 1) >= 5 ? <G clipPath={`url(#cf${id})`}><Sheen t={t} strength={0.3} /></G> : null}
        {mat.sparkle ? <Sparkles t={t} at={[[28, 24, 6], [76, 30, 4], [70, 70, 3.5]]} /> : null}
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

// ── Moving light ────────────────────────────────────────────────────────────────────────────
/** the art's clock: live when big enough to notice, a fixed `t` when given (null = still pose) */
function useArtTime(size: number, t?: number | null) {
  const live = useClock(t === undefined && size >= 70);
  return t === undefined ? live : t;
}

/** a bright diagonal band that sweeps across whatever clip it sits in, every `period` ms */
function Sheen({ t, w = 100, h = 100, period = 4200, offset = 0, strength = 0.35 }: { t: number | null; w?: number; h?: number; period?: number; offset?: number; strength?: number }) {
  if (t === null) return null;
  const p = loop(t, period, offset);
  if (p > 0.45) return null;
  const x = -0.4 * w + (p / 0.45) * 1.9 * w;
  const k = h * 0.3;
  return (
    <G>
      <Polygon points={`${x},0 ${x + 0.16 * w},0 ${x + 0.16 * w - k},${h} ${x - k},${h}`} fill="#FFFFFF" opacity={strength} />
      <Polygon points={`${x + 0.22 * w},0 ${x + 0.26 * w},0 ${x + 0.26 * w - k},${h} ${x + 0.22 * w - k},${h}`} fill="#FFFFFF" opacity={strength * 0.6} />
    </G>
  );
}

/** four-point sparkles that pop one after another; the still pose shows them all */
function Sparkles({ t, at, period = 2600 }: { t: number | null; at: [number, number, number][]; period?: number }) {
  return (
    <G>
      {at.map(([x, y, r], i) => {
        const s = t === null ? 1 : blip(loop(t, period, -i * (period / at.length)), 0, 0.42);
        return s > 0.03 ? <Path key={i} d={glint(x, y, r * s)} fill="#FFFFFF" opacity={0.95} /> : null;
      })}
    </G>
  );
}

// ── The mask ────────────────────────────────────────────────────────────────────────────────
const HEAD = 'M50 4 C76 4 90 24 90 50 C90 76 72 95 50 95 C28 95 10 76 10 50 C10 24 24 4 50 4 Z';
const EYE_L = 'M23 50 C29 41 42 43 45 51 C40 58 29 58 23 50 Z';
const EYE_R = 'M77 50 C71 41 58 43 55 51 C60 58 71 58 77 50 Z';

/**
 * A luchador mask in your colours that changes character as you climb: a rookie's plain mask,
 * flames for the técnico, wings at silver, horns and fangs at gold, a crown and tears when it's
 * jewelled, and the legend's starred eye and aura at diamond. Your emblem sits on the forehead.
 * Big masks move: light sweeps over them, the eyes glow from silver, the flames flicker at gold,
 * the sequins sparkle at the top.
 */
export function Mask({ look, size, t: fixed }: { look: Look; size: number; t?: number | null }) {
  const id = useSvgId();
  const t = useArtTime(size, fixed);
  const [a, b] = look.color.colors;
  const acc = look.color.accent;
  const mat = materialFor(look.level ?? 1);
  const tier = ['brass', 'bronze', 'silver', 'gold', 'jewelled', 'diamond'].indexOf(mat.key);
  const tierName = MASKS[Math.max(0, tier)].name;
  // eyes glow in your accent from silver up, breathing in and out
  const eyeGlow = tier < 2 ? 0 : t === null ? 0.75 : 0.45 + 0.5 * pulse(loop(t, 2200));
  const flick = (o: number) => (t === null ? 1 : 0.88 + 0.12 * Math.sin(t / 110 + o) * Math.cos(t / 170 + o * 2));
  const aura = t === null ? 0.6 : 0.4 + 0.4 * pulse(loop(t, 3000));
  const eyeCol = lum(acc) > 0.3 ? acc : a;
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${tierName} mask in your colours, ${look.emblem.name} emblem`}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={`m${id}`} cx="42%" cy="35%" r="70%"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></RadialGradient>
          <RadialGradient id={`hl${id}`} cx="38%" cy="22%" r="45%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} /><Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} /></RadialGradient>
          <LinearGradient id={`dk${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0.5" stopColor="#000" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={0.45} /></LinearGradient>
          <LinearGradient id={`mt${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={mat.metal[0]} /><Stop offset="0.5" stopColor={mat.metal[1]} /><Stop offset="1" stopColor={mat.metal[2]} /></LinearGradient>
          <RadialGradient id={`eye${id}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#FFFFFF" /><Stop offset="0.35" stopColor={eyeCol} /><Stop offset="1" stopColor={eyeCol} stopOpacity={0} /></RadialGradient>
          <RadialGradient id={`au${id}`} cx="50%" cy="50%" r="50%"><Stop offset="0.55" stopColor={mat.metal[1]} stopOpacity={0.8} /><Stop offset="1" stopColor={mat.metal[1]} stopOpacity={0} /></RadialGradient>
          <ClipPath id={`hd${id}`}><Path d={HEAD} /></ClipPath>
        </Defs>
        {tier === 5 ? <Circle cx={50} cy={50} r={50} fill={`url(#au${id})`} opacity={aura} /> : null}
        <Ellipse cx={51} cy={96} rx={26} ry={3} fill="#000" opacity={0.4} />
        {/* gold: horns behind the head */}
        {tier === 3 ? (
          <G fill={`url(#mt${id})`} stroke={mat.metal[2]} strokeWidth={0.6}>
            <Path d="M24 22 C16 12 8 8 3 9 C10 13 14 20 16 30 Z" />
            <Path d="M76 22 C84 12 92 8 97 9 C90 13 86 20 84 30 Z" />
          </G>
        ) : null}
        {/* silver: swept wings at the temples */}
        {tier === 2 ? (
          <G fill={`url(#mt${id})`} stroke={mat.metal[2]} strokeWidth={0.6}>
            <Path d="M14 44 C4 34 2 20 8 10 C12 22 18 30 26 36 Z" />
            <Path d="M86 44 C96 34 98 20 92 10 C88 22 82 30 74 36 Z" />
            <Path d="M12 50 C2 44 0 34 3 26 C8 36 14 40 22 44 Z" opacity={0.75} />
            <Path d="M88 50 C98 44 100 34 97 26 C92 36 86 40 78 44 Z" opacity={0.75} />
          </G>
        ) : null}

        <Path d={HEAD} fill={`url(#m${id})`} />
        <G clipPath={`url(#hd${id})`}>
          {/* every mask: a centre stripe */}
          <Path d="M50 4 C53 14 55 22 54 30 L46 30 C45 22 47 14 50 4 Z" fill={acc} />
          {/* bronze: flames over the eyes; gold: taller flames that flicker */}
          {tier === 1 || tier === 3 ? (
            <G fill={acc}>
              <G transform={`translate(30 46) scale(1 ${flick(0)}) translate(-30 -46)`}><Path d={tier === 3 ? 'M16 46 C18 30 26 22 34 18 C30 28 38 30 46 40 C38 36 28 38 21 47 Z' : 'M16 44 C24 26 40 28 46 40 C38 36 28 38 21 47 Z'} /></G>
              <G transform={`translate(70 46) scale(1 ${flick(1.7)}) translate(-70 -46)`}><Path d={tier === 3 ? 'M84 46 C82 30 74 22 66 18 C70 28 62 30 54 40 C62 36 72 38 79 47 Z' : 'M84 44 C76 26 60 28 54 40 C62 36 72 38 79 47 Z'} /></G>
            </G>
          ) : null}
          {/* silver: feathered brows that run into the wings */}
          {tier === 2 ? (
            <G fill={acc}>
              <Path d="M10 42 C20 34 34 34 46 42 C34 38 22 40 12 48 Z" />
              <Path d="M90 42 C80 34 66 34 54 42 C66 38 78 40 88 48 Z" />
            </G>
          ) : null}
          {/* jewelled: teardrops under the eyes; diamond: a star round the left eye */}
          {tier === 4 ? (
            <G fill={acc}>
              <Path d="M33 60 C35 66 35 70 33 74 C31 70 31 66 33 60 Z" />
              <Path d="M67 60 C69 66 69 70 67 74 C65 70 65 66 67 60 Z" />
              <Path d="M14 40 C22 32 38 32 46 40 L44 43 C36 37 24 37 16 44 Z" />
              <Path d="M86 40 C78 32 62 32 54 40 L56 43 C64 37 76 37 84 44 Z" />
            </G>
          ) : null}
          {tier === 5 ? <Polygon points={star(34, 50, 20)} fill={acc} opacity={0.95} /> : null}
          {tier === 5 ? <Path d="M86 40 C78 32 62 32 54 40 L56 43 C64 37 76 37 84 44 Z" fill={acc} /> : null}
          <Path d={HEAD} fill={`url(#dk${id})`} />
          <Path d={HEAD} fill={`url(#hl${id})`} />
          <Sheen t={t} strength={0.3} period={tier >= 4 ? 3400 : 4600} />
        </G>

        {/* eyes, with a glowing light inside from silver up */}
        <Path d={EYE_L} fill="#0C0C10" stroke={tier === 5 ? '#FFFFFF' : acc} strokeWidth={2.2} />
        <Path d={EYE_R} fill="#0C0C10" stroke={acc} strokeWidth={2.2} />
        {eyeGlow > 0 ? (
          <G opacity={eyeGlow}>
            <Ellipse cx={34.5} cy={50.5} rx={9} ry={5.5} fill={`url(#eye${id})`} />
            <Ellipse cx={65.5} cy={50.5} rx={9} ry={5.5} fill={`url(#eye${id})`} />
          </G>
        ) : null}
        {/* nose and mouth; fangs at gold */}
        <Path d="M50 54 L46 66 L54 66 Z" fill="#000" opacity={0.18} />
        <Ellipse cx={50} cy={77} rx={11} ry={6.5} fill="#0C0C10" stroke={tier >= 3 ? `url(#mt${id})` : acc} strokeWidth={2.2} />
        {tier === 3 ? <G fill="#F4F4F6"><Polygon points="43,72 46,72 44.5,77" /><Polygon points="54,72 57,72 55.5,77" /></G> : null}
        {/* the trim round the edge in your level's metal, sequins from jewelled up */}
        <Path d="M10 50 C10 76 28 95 50 95 C72 95 90 76 90 50" stroke={`url(#mt${id})`} strokeWidth={tier === 0 ? 2 : 3} fill="none" />
        {tier >= 4 ? Array.from({ length: 13 }, (_, i) => {
          const ang = Math.PI * (i / 12);
          const lit = t === null ? 0 : blip(loop(t, 2400), i / 13, 0.18);
          return <Circle key={i} cx={50 + Math.cos(ang) * 40} cy={50 + Math.sin(ang) * 45} r={1.3 + lit * 0.9} fill={mat.key === 'diamond' ? '#FFFFFF' : GEMS[i % 4]} stroke="#000" strokeOpacity={0.3} strokeWidth={0.3} />;
        }) : null}
        {/* laces */}
        {[0, 1, 2].map((i) => <Path key={i} d={`M44 ${88 + i * 2.5} L56 ${88 + i * 2.5}`} stroke={acc} strokeWidth={1.2} opacity={0.8} />)}
        {/* a plate for the emblem, under a crown when jewelled */}
        <Circle cx={50} cy={22} r={13} fill="#0C0C10" opacity={0.55} stroke={`url(#mt${id})`} strokeWidth={2} />
        {tier >= 4 ? (
          <G>
            <Path d="M38 10 L36 0.5 L43.5 5 L50 -1 L56.5 5 L64 0.5 L62 10 Z" fill={`url(#mt${id})`} stroke={mat.metal[2]} strokeWidth={0.6} />
            {[36, 50, 64].map((x, i) => <Circle key={x} cx={x} cy={i === 1 ? 1.5 : 2} r={1.6} fill={mat.key === 'diamond' ? '#FFFFFF' : GEMS[i]} />)}
          </G>
        ) : null}
        {mat.sparkle ? <Sparkles t={t} at={[[24, 22, 5], [80, 66, 4], [72, 16, 3.5]]} /> : null}
      </Svg>
      <EmblemOver icon={look.emblem.icon} color={lum(acc) > 0.3 ? acc : lum(a) > 0.3 ? a : '#FFFFFF'} x={size * 0.5} y={size * 0.22} size={size * 0.2} />
    </View>
  );
}

// ── The belt ────────────────────────────────────────────────────────────────────────────────
const PLATE: Record<string, string> = {
  // a club title: a plain octagon
  oct: 'M78 8 L162 8 L184 30 L184 70 L162 92 L78 92 L56 70 L56 30 Z',
  // a national title: a round plate with wings
  round: 'M120 4 C146 4 166 24 166 50 C166 76 146 96 120 96 C94 96 74 76 74 50 C74 24 94 4 120 4 Z',
  // a world title: a big crowned plate
  crown: 'M70 16 L104 16 L120 10 L136 16 L170 16 L190 36 L186 72 L160 97 L80 97 L54 72 L50 36 Z',
};

/**
 * A title belt in your colours: the strap is your gear colour, tooled and stitched in your accent,
 * with plates in your level's metal. The plate grows with you, from a club octagon to a winged
 * national title to a crowned world title, with gems as it gets rarer. Big belts move from silver
 * up: light runs across the plates, the centre stone glows, the stitching lights up in a chase.
 */
export function Belt({ look, label, width, t: fixed }: { look: Look; label: string; width: number; t?: number | null }) {
  const id = useSvgId();
  const t = useArtTime(width * 0.6, fixed);
  const mat = materialFor(look.level ?? 1);
  const tier = ['brass', 'bronze', 'silver', 'gold', 'jewelled', 'diamond'].indexOf(mat.key);
  const [a, b] = look.color.colors;
  const acc = look.color.accent;
  const shape = tier >= 3 ? 'crown' : tier === 2 ? 'round' : 'oct';
  const anim = tier >= 2 ? t : null;
  const height = width * 0.42;
  const stone = anim === null ? 0.5 : 0.25 + 0.6 * pulse(loop(anim, 2600));
  const text = label.length > 4 ? label.toUpperCase().slice(0, 12) : label;
  const fs = text.length > 6 ? Math.max(9, 16 - (text.length - 6) * 1.1) : 16;
  return (
    <View style={{ width, height }} accessibilityLabel={`Your ${BELTS[Math.max(0, tier)].name.toLowerCase()} belt, ${look.emblem.name} emblem`}>
      <Svg width={width} height={height} viewBox="0 0 240 100">
        <Defs>
          <LinearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={mat.metal[0]} /><Stop offset="0.4" stopColor={mat.metal[1]} /><Stop offset="1" stopColor={mat.metal[2]} /></LinearGradient>
          <LinearGradient id={`sp${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></LinearGradient>
          <LinearGradient id={`st${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} /><Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={0.4} /></LinearGradient>
          <RadialGradient id={`gem${id}`} cx="40%" cy="35%" r="70%"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></RadialGradient>
          <RadialGradient id={`glw${id}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} /><Stop offset="0.4" stopColor={a} stopOpacity={0.6} /><Stop offset="1" stopColor={a} stopOpacity={0} /></RadialGradient>
          <LinearGradient id={`hl${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} /><Stop offset="0.3" stopColor="#FFFFFF" stopOpacity={0} /></LinearGradient>
          <ClipPath id={`pl${id}`}><Path d={PLATE[shape]} />{[28, 212].map((cx) => <Rect key={cx} x={cx - 19} y={29} width={38} height={42} rx={8} />)}</ClipPath>
        </Defs>
        <Ellipse cx={120} cy={96} rx={110} ry={3.5} fill="#000" opacity={0.4} />
        {/* the strap in your colours, tooled edges and stitching in your accent */}
        <Rect x={0} y={33} width={240} height={34} rx={10} fill={`url(#sp${id})`} />
        <Rect x={0} y={33} width={240} height={34} rx={10} fill={`url(#st${id})`} />
        <Rect x={3} y={37} width={234} height={26} rx={7} fill="none" stroke={acc} strokeOpacity={0.35} strokeWidth={0.8} />
        {[38.5, 61.5].map((y, row) => Array.from({ length: 22 }, (_, i) => {
          const lit = anim === null || tier < 5 ? 0 : blip(loop(anim, 2000), i / 22, 0.12);
          return <Circle key={`${row}${i}`} cx={8 + i * 11} cy={y} r={0.9 + lit * 1.1} fill={lit ? '#FFFFFF' : acc} opacity={0.45 + lit * 0.55} />;
        }))}
        {/* wings either side of the national and world plates */}
        {shape !== 'oct' ? [1, -1].map((sd) => (
          <G key={sd} transform={sd === -1 ? 'translate(240 0) scale(-1 1)' : undefined}>
            <Path d="M76 26 L46 30 L54 38 L40 42 L52 50 L40 58 L54 62 L46 70 L76 74 Z" fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={1} />
            <Path d="M76 34 L56 38 M76 50 L50 50 M76 66 L56 62" stroke={mat.metal[2]} strokeWidth={0.8} opacity={0.7} />
          </G>
        )) : null}
        {/* side plates */}
        {[28, 212].map((cx) => (
          <G key={cx}>
            <Rect x={cx - 19} y={29} width={38} height={42} rx={shape === 'round' ? 19 : 8} fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={1.5} />
            <Rect x={cx - 14} y={34} width={28} height={32} rx={shape === 'round' ? 14 : 5} fill={`url(#sp${id})`} stroke={mat.metal[2]} strokeWidth={0.8} />
            <Polygon points={star(cx, 50, 9)} fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={0.6} />
            <Rect x={cx - 19} y={29} width={38} height={42} rx={shape === 'round' ? 19 : 8} fill={`url(#hl${id})`} />
          </G>
        ))}
        {/* centre plate */}
        <Path d={PLATE[shape]} fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={2} />
        {/* enamel in your colours inside the plate's rim */}
        <Path d={PLATE[shape]} transform="translate(120 52) scale(0.84) translate(-120 -52)" fill={`url(#sp${id})`} stroke={mat.metal[2]} strokeWidth={1.4} />
        <Path d={PLATE[shape]} transform="translate(120 52) scale(0.84) translate(-120 -52)" fill={`url(#st${id})`} />
        {shape === 'crown' ? (
          <G>
            <Path d="M96 17 L92 3 L104 9 L120 0 L136 9 L148 3 L144 17 Z" fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={1} />
            {[92, 120, 148].map((x, i) => <Circle key={x} cx={x} cy={i === 1 ? 2 : 4} r={2.4} fill={tier >= 4 ? (mat.key === 'diamond' ? '#FFFFFF' : GEMS[i]) : mat.metal[0]} stroke="#000" strokeOpacity={0.3} strokeWidth={0.4} />)}
          </G>
        ) : null}
        {/* the stone behind your emblem glows from gold up */}
        {tier >= 3 ? <Circle cx={120} cy={38} r={26} fill={`url(#glw${id})`} opacity={stone} /> : null}
        <Circle cx={120} cy={38} r={17.5} fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={1} />
        <Circle cx={120} cy={38} r={14.5} fill="#0C0C10" />
        <Circle cx={120} cy={38} r={14.5} fill={`url(#gem${id})`} opacity={0.35} />
        <Rect x={84} y={58} width={72} height={20} rx={3} fill={`url(#g${id})`} stroke={mat.metal[2]} strokeWidth={1} />
        <SvgText x={120} y={68 + fs * 0.36} fontFamily={SANS} fontSize={fs} fontWeight="bold" fill={mat.ink} textAnchor="middle" letterSpacing={1}>{text}</SvgText>
        {/* gems round the plate, diamonds at the top level */}
        {Array.from({ length: mat.gems }, (_, i) => {
          const pts = [[70, 36], [170, 36], [70, 68], [170, 68], [98, 88], [142, 88], [60, 52], [180, 52]];
          const [x, y] = pts[i];
          return <Circle key={i} cx={x} cy={y} r={3.2} fill={mat.key === 'diamond' ? '#FFFFFF' : GEMS[i % 4]} stroke="#000" strokeOpacity={0.35} strokeWidth={0.6} />;
        })}
        {tier >= 4 ? [28, 212].map((cx) => <Circle key={cx} cx={cx} cy={50} r={4} fill={mat.key === 'diamond' ? '#FFFFFF' : '#FF4D6D'} stroke="#000" strokeOpacity={0.3} strokeWidth={0.6} />) : null}
        <Path d={PLATE[shape]} fill={`url(#hl${id})`} />
        <G clipPath={`url(#pl${id})`}><Sheen t={anim} w={240} h={100} period={tier >= 4 ? 3200 : 4200} strength={0.38} /></G>
        {mat.sparkle ? <Sparkles t={anim} at={[[84, 22, 7], [176, 40, 5], [60, 66, 4], [200, 34, 4]]} /> : null}
      </Svg>
      <EmblemOver icon={look.emblem.icon} color={lum(acc) > 0.3 ? acc : lum(a) > 0.3 ? a : '#FFFFFF'} x={width * 0.5} y={height * 0.38} size={height * 0.24} />
    </View>
  );
}

