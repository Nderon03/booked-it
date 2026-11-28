import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { c, font, radius, space } from '@/theme/tokens';

export function Screen({ children, scroll = true, padded = true }: { children: React.ReactNode; scroll?: boolean; padded?: boolean }) {
  const inner = <View style={[{ width: '100%', maxWidth: 640, alignSelf: 'center' }, padded && { padding: space(4), gap: space(4) }]}>{children}</View>;
  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}

export function H1({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[s.h1, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[s.h2, style]}>{children}</Text>;
}
export function P({ children, muted, style, numberOfLines }: { children: React.ReactNode; muted?: boolean; style?: TextStyle; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[s.p, muted && { color: c.muted }, style]}>{children}</Text>;
}
export function Label({ children, color = c.muted }: { children: React.ReactNode; color?: string }) {
  return <Text style={[s.label, { color }]}>{children}</Text>;
}

export function Card({ children, style, onPress, tone }: { children: React.ReactNode; style?: ViewStyle; onPress?: () => void; tone?: 'primary' | 'lock' | 'good' | 'bad' }) {
  const toneStyle = tone ? { borderColor: { primary: c.primary, lock: c.lock, good: c.good, bad: c.bad }[tone] } : null;
  const body = <View style={[s.card, toneStyle, style]}>{children}</View>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.85 }}>{body}</Pressable> : body;
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, small }: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; loading?: boolean; disabled?: boolean; small?: boolean }) {
  const bg = { primary: c.primary, secondary: c.surfaceAlt, ghost: 'transparent', danger: c.badSoft }[variant];
  const fg = { primary: c.onPrimary, secondary: c.text, ghost: c.primary, danger: c.bad }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, variant === 'secondary' && { borderWidth: 1, borderColor: c.borderStrong }]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, small && { fontSize: 15 }, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Input(props: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: space(1.5) }}>
      {props.label ? <Label>{props.label}</Label> : null}
      <TextInput placeholderTextColor={c.faint} {...props} style={[s.input, props.multiline && { minHeight: 90, textAlignVertical: 'top' }, props.style]} />
    </View>
  );
}

export function Chip({ label, active, onPress, color = c.primary }: { label: string; active?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} onPress={onPress} style={[s.chip, active && { backgroundColor: color, borderColor: color }]}>
      <Text style={[s.chipText, active && { color: c.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

export function Row({ children, style, gap = 2 }: { children: React.ReactNode; style?: ViewStyle; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space(gap) }, style]}>{children}</View>;
}

export function Loading() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(10), backgroundColor: c.bg }}><ActivityIndicator color={c.primary} /></View>;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space(8), gap: space(2) }}>
      <H2 style={{ textAlign: 'center' }}>{title}</H2>
      {body ? <P muted style={{ textAlign: 'center' }}>{body}</P> : null}
      {action}
    </Card>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return <P style={{ color: c.bad }}>{(error as Error).message ?? String(error)}</P>;
}

export function Disclaimer() {
  return <P muted style={{ fontSize: 12, textAlign: 'center' }}>BOOKED IT is an unofficial fan game. It is not affiliated with, endorsed by or connected to WWE or any wrestling promotion. Free to play — no betting, no prizes.</P>;
}

const s = StyleSheet.create({
  h1: { fontFamily: font.displayHeavy, fontSize: 34, color: c.text, letterSpacing: 0.5, textTransform: 'uppercase' },
  h2: { fontFamily: font.display, fontSize: 22, color: c.text, letterSpacing: 0.3, textTransform: 'uppercase' },
  p: { fontFamily: font.body, fontSize: 15, lineHeight: 21, color: c.text },
  label: { fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: space(4), gap: space(3) },
  btn: { minHeight: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(5) },
  btnSmall: { minHeight: 38, paddingHorizontal: space(3.5) },
  btnText: { fontFamily: font.display, fontSize: 18, letterSpacing: 0.6, textTransform: 'uppercase' },
  input: { backgroundColor: c.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, color: c.text, fontFamily: font.body, fontSize: 16, paddingHorizontal: space(3.5), paddingVertical: space(3) },
  chip: { paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: 1, borderColor: c.borderStrong },
  chipText: { fontFamily: font.bodySemi, fontSize: 13, color: c.text },
});
