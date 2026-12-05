import React from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { c, font, radius, space, themed } from '@/theme/tokens';
import { useKeepScroll } from '@/lib/keepScroll';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, scroll = true, padded = true, refreshControl }: { children: React.ReactNode; scroll?: boolean; padded?: boolean; refreshControl?: React.ReactElement }) {
  const keep = useKeepScroll();
  const inner = <View style={[s.column, padded && { padding: space(4), gap: space(4) }]}>{children}</View>;
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ArenaBackdrop />
      {scroll ? (
        <ScrollView {...keep} contentContainerStyle={{ paddingBottom: space(12) }} keyboardShouldPersistTaps="handled" refreshControl={refreshControl as never}>
          {inner}
        </ScrollView>
      ) : inner}
    </SafeAreaView>
  );
}

/**
 * The arena behind every screen: a warm red haze from the lighting rig and two faint spotlight
 * beams, fading to black. Purely decorative (no touches, nothing for screen readers).
 */
export function ArenaBackdrop({ tint = c.primary, height = 520 }: { tint?: string; height?: number }) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, right: 0, top: 0, height, alignItems: 'center' }}>
      {/* sized to the content column, so wide screens get the same lighting rather than giant beams */}
      <Svg width="100%" height="100%" viewBox="0 0 400 520" preserveAspectRatio="xMidYMin slice" style={{ maxWidth: 720 }}>
        <Defs>
          <RadialGradient id={`haze${id}`} cx="50%" cy="0%" rx="75%" ry="60%" fx="50%" fy="0%">
            <Stop offset="0" stopColor={tint} stopOpacity="0.22" />
            <Stop offset="0.55" stopColor={tint} stopOpacity="0.06" />
            <Stop offset="1" stopColor={tint} stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={`beam${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFF4DC" stopOpacity="0.10" />
            <Stop offset="1" stopColor="#FFF4DC" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="520" fill={`url(#haze${id})`} />
        <Polygon points="70,0 110,0 230,520 120,520" fill={`url(#beam${id})`} />
        <Polygon points="300,0 335,0 290,520 175,520" fill={`url(#beam${id})`} />
      </Svg>
    </View>
  );
}

/** Broadcast-graphic slant: a box leaned like a TV lower-third, with its contents kept upright. */
export function Slant({ children, color, deg = 12, style }: { children: React.ReactNode; color: string; deg?: number; style?: ViewStyle }) {
  return (
    <View style={[{ backgroundColor: color, transform: [{ skewX: `-${deg}deg` }], alignSelf: 'flex-start' }, style]}>
      <View style={{ transform: [{ skewX: `${deg}deg` }] }}>{children}</View>
    </View>
  );
}

// ── type ──────────────────────────────────────────────────────────────────────────────────
export function Display({ children, style, numberOfLines }: { children: React.ReactNode; style?: TextStyle; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[s.display, style]}>{children}</Text>;
}
export function H1({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[s.h1, style]}>{children}</Text>;
}
export function H2({ children, style, numberOfLines }: { children: React.ReactNode; style?: TextStyle; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[s.h2, style]}>{children}</Text>;
}
export function P({ children, muted, faint, style, numberOfLines }: { children: React.ReactNode; muted?: boolean; faint?: boolean; style?: TextStyle; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[s.p, muted && { color: c.muted }, faint && { color: c.faint }, style]}>{children}</Text>;
}
export function Strong({ children, style, numberOfLines }: { children: React.ReactNode; style?: TextStyle; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[s.p, { fontFamily: font.bodySemi }, style]}>{children}</Text>;
}
export function Label({ children, color = c.muted, style }: { children: React.ReactNode; color?: string; style?: TextStyle }) {
  return <Text style={[s.label, { color }, style]}>{children}</Text>;
}

/** Section title as a broadcast chyron: a red slanted tag with the rope line running off it. */
export function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between' }} gap={3}>
      <Row gap={0} style={{ flex: 1 }}>
        <Slant color={c.fill} style={{ paddingHorizontal: space(3), paddingVertical: 3, marginLeft: 4 }}>
          <Text style={s.chyron} numberOfLines={1}>{title}</Text>
        </Slant>
        <View style={{ flex: 1, height: 2, marginLeft: 6, backgroundColor: c.primary, opacity: 0.28 }} />
      </Row>
      {action}
    </Row>
  );
}

export function Ropes({ width = 36, color = c.primary }: { width?: number; color?: string }) {
  return (
    <View style={{ gap: 2 }}>
      {[1, 0.6, 0.3].map((o) => <View key={o} style={{ width, height: 2, borderRadius: 1, backgroundColor: color, opacity: o }} />)}
    </View>
  );
}

// ── surfaces ──────────────────────────────────────────────────────────────────────────────
export function Card({ children, style, onPress, tone, stripe }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void; tone?: 'primary' | 'gold' | 'good' | 'bad'; stripe?: string }) {
  const toneStyle = tone ? { borderColor: { primary: c.primary, gold: c.gold, good: c.good, bad: c.bad }[tone] } : null;
  const body = (
    <View style={[s.card, toneStyle, stripe ? { paddingLeft: space(5) } : null, style]}>
      {stripe ? <View style={[s.stripe, { backgroundColor: stripe }]} /> : null}
      {children}
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.88, transform: [{ scale: 0.995 }] }}>
      {body}
    </Pressable>
  ) : body;
}

/** Slanted slab buttons with a heavy bottom edge — like a graphic on a WWE broadcast. */
export function Button({ title, onPress, variant = 'primary', loading, disabled, small, icon }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold'; loading?: boolean; disabled?: boolean; small?: boolean; icon?: IconName }) {
  const bg = { primary: c.fill, secondary: c.surfaceAlt, ghost: 'transparent', danger: c.badSoft, gold: c.gold }[variant];
  const fg = { primary: c.onPrimary, secondary: c.text, ghost: c.primary, danger: c.bad, gold: c.onGold }[variant];
  const edge = { primary: '#9E2B25', secondary: '#0B0C10', ghost: 'transparent', danger: 'transparent', gold: '#B98A1E' }[variant];
  const slab = variant !== 'ghost';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        { backgroundColor: pressed && variant === 'primary' ? c.primaryPressed : bg, opacity: disabled ? 0.4 : 1 },
        slab && { transform: [{ skewX: '-10deg' }, { translateY: pressed ? 2 : 0 }], borderBottomWidth: pressed ? 1 : 3, borderBottomColor: edge },
        variant === 'secondary' && { borderWidth: 1, borderColor: c.borderStrong, borderBottomWidth: pressed ? 1 : 3, borderBottomColor: edge },
        variant === 'primary' && !disabled && { shadowColor: c.primary, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
      ]}
    >
      <View style={slab ? { transform: [{ skewX: '10deg' }] } : undefined}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <Row gap={2}>
            {icon ? <Ionicons name={icon} size={small ? 15 : 18} color={fg} /> : null}
            <Text style={[s.btnText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>
          </Row>
        )}
      </View>
    </Pressable>
  );
}

export function Input(props: TextInputProps & { label?: string }) {
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={{ gap: space(1.5) }}>
      {props.label ? <Label>{props.label}</Label> : null}
      <TextInput
        placeholderTextColor={c.faint}
        {...props}
        onFocus={(e) => { setFocus(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); props.onBlur?.(e); }}
        style={[s.input, focus && { borderColor: c.primary }, props.multiline && { minHeight: 96, textAlignVertical: 'top' }, props.style]}
      />
    </View>
  );
}

export function Chip({ label, active, onPress, color = c.primary, icon }: { label: string; active?: boolean; onPress?: () => void; color?: string; icon?: IconName }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress} style={[s.chip, active && { backgroundColor: color, borderColor: color }]}>
      <Row gap={1.5} style={{ transform: [{ skewX: '10deg' }] }}>
        {icon ? <Ionicons name={icon} size={13} color={active ? (color === c.gold ? c.onGold : c.onPrimary) : c.muted} /> : null}
        <Text style={[s.chipText, active && { color: color === c.gold ? c.onGold : c.onPrimary }]}>{label}</Text>
      </Row>
    </Pressable>
  );
}

/** iOS-style segmented control. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={s.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={[s.segmentItem, on && s.segmentOn]}>
            <Text numberOfLines={1} style={[s.segmentText, on && { color: c.onPrimary }, { transform: [{ skewX: '10deg' }] }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Small status pill: "BELL IN 2D 7H", "TAPED", "LOCKED". */
export function Pill({ label, color = c.muted, icon, solid }: { label: string; color?: string; icon?: IconName; solid?: boolean }) {
  return (
    <View style={[s.pill, { borderColor: solid ? color : `${color}55`, backgroundColor: solid ? color : `${color}18` }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, transform: [{ skewX: '12deg' }] }}>
        {icon ? <Ionicons name={icon} size={12} color={solid ? c.onGold : color} /> : null}
        <Text style={[s.pillText, { color: solid ? c.onGold : color }]}>{label}</Text>
      </View>
    </View>
  );
}

export function ProgressBar({ value, color = c.primary }: { value: number; color?: string }) {
  return (
    <View style={s.track}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', borderRadius: 3, backgroundColor: color }} />
    </View>
  );
}

export function Avatar({ name, size = 34, highlight }: { name: string; size?: number; highlight?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
  const hues = [c.primary, c.smackdown, c.gold, c.good, c.futures, c.bronze];
  const tint = hues[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % hues.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `${tint}26`, borderWidth: highlight ? 2 : 1, borderColor: highlight ? c.primary : `${tint}55`, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: Math.max(11, size * 0.38), color: tint }}>{initials}</Text>
    </View>
  );
}

export function Row({ children, style, gap = 2 }: { children: React.ReactNode; style?: ViewStyle; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space(gap) }, style]}>{children}</View>;
}

export function Loading() {
  // a quiet outline of the page while it loads, rather than a spinner
  const v = React.useRef(new Animated.Value(0.45)).current;
  React.useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 0.9, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(v, { toValue: 0.45, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    a.start();
    return () => a.stop();
  }, [v]);
  const block = (h: number, w: number | `${number}%` = '100%', r = radius.lg) => <Animated.View style={{ height: h, width: w, borderRadius: r, backgroundColor: c.surfaceAlt, opacity: v }} />;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ flex: 1, padding: space(4), gap: space(3), backgroundColor: c.bg, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
      {block(22, '55%', radius.sm)}
      {block(96)}
      {block(72)}
      {block(72)}
    </View>
  );
}

export function Empty({ title, body, action, icon = 'sparkles-outline' }: { title: string; body?: string; action?: React.ReactNode; icon?: IconName }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space(9), gap: space(2.5) }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={24} color={c.muted} />
      </View>
      <H2 style={{ textAlign: 'center' }}>{title}</H2>
      {body ? <P muted style={{ textAlign: 'center', maxWidth: 320 }}>{body}</P> : null}
      {action}
    </Card>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <Row style={{ backgroundColor: c.badSoft, padding: space(3), borderRadius: radius.md }} gap={2}>
      <Ionicons name="alert-circle" size={18} color={c.bad} />
      <P style={{ color: c.bad, flex: 1 }}>{(error as Error).message ?? String(error)}</P>
    </Row>
  );
}

export function Disclaimer() {
  return <P faint style={{ fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: space(4) }}>BOOKED IT is an unofficial fan game, not affiliated with or endorsed by WWE or any wrestling promotion. Free to play. No betting, no prizes.</P>;
}

const s = themed(() => StyleSheet.create({
  column: { width: '100%', maxWidth: 600, alignSelf: 'center' },
  display: { fontFamily: font.displayHeavy, fontSize: 42, lineHeight: 44, color: c.text, textTransform: 'uppercase', letterSpacing: 0.2, transform: [{ skewX: '-6deg' }], textShadowColor: c.glow, textShadowRadius: 12 },
  h1: { fontFamily: font.displayHeavy, fontSize: 30, lineHeight: 33, color: c.text, textTransform: 'uppercase', letterSpacing: 0.3, transform: [{ skewX: '-6deg' }] },
  chyron: { fontFamily: font.displayHeavy, fontSize: 17, lineHeight: 21, color: '#FFFFFF', textTransform: 'uppercase', letterSpacing: 1 },
  h2: { fontFamily: font.display, fontSize: 21, lineHeight: 24, color: c.text, textTransform: 'uppercase', letterSpacing: 0.4 },
  p: { fontFamily: font.body, fontSize: 15, lineHeight: 21, color: c.text },
  label: { fontFamily: font.bodySemi, fontSize: 11.5, letterSpacing: 1.1, textTransform: 'uppercase' },
  card: { backgroundColor: c.surface, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, borderTopColor: 'rgba(244,238,227,0.14)', padding: space(4), gap: space(3), overflow: 'hidden' },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  btn: { minHeight: 50, borderRadius: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(5) },
  btnSmall: { minHeight: 36, paddingHorizontal: space(3.5), borderRadius: 3 },
  btnText: { fontFamily: font.displayHeavy, fontSize: 18, letterSpacing: 1, textTransform: 'uppercase' },
  input: { backgroundColor: c.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, color: c.text, fontFamily: font.body, fontSize: 16, paddingHorizontal: space(3.5), paddingVertical: space(3.25) },
  chip: { paddingHorizontal: space(3), paddingVertical: space(1.75), borderRadius: 3, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface, transform: [{ skewX: '-10deg' }] },
  chipText: { fontFamily: font.bodySemi, fontSize: 13, color: c.text },
  segment: { flexDirection: 'row', backgroundColor: c.surface, borderRadius: 4, padding: 3, borderWidth: 1, borderColor: c.border, gap: 3 },
  segmentItem: { flex: 1, paddingVertical: space(2), borderRadius: 2, alignItems: 'center', transform: [{ skewX: '-10deg' }] },
  segmentOn: { backgroundColor: c.fill },
  segmentText: { fontFamily: font.display, fontSize: 15, letterSpacing: 0.6, textTransform: 'uppercase', color: c.muted },
  pill: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 2, paddingHorizontal: space(2.5), paddingVertical: 3, transform: [{ skewX: '-12deg' }] },
  pillText: { fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase' },
  track: { height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' },
}));

/** A screen's data didn't load: say why, offer a retry (never an endless spinner). */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const raw = (error as Error)?.message ?? String(error);
  const msg = (error as Error)?.name === 'AbortError' ? 'The server took too long to answer.' : /fetch|network|offline/i.test(raw) ? 'Check your connection, then try again.' : raw;
  return (
    <Screen>
      <Card style={{ alignItems: 'center', gap: space(3), paddingVertical: space(8) }}>
        <Ionicons name="cloud-offline-outline" size={30} color={c.muted} />
        <H2 style={{ textAlign: 'center' }}>Couldn’t load this</H2>
        <P muted style={{ textAlign: 'center', fontSize: 14 }}>{msg}</P>
        <Button title="Try again" icon="refresh" onPress={onRetry} />
      </Card>
    </Screen>
  );
}
