import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BeltMark } from './Logo';
import { Disclaimer, P, Row, Screen } from './ui';
import { c, font, radius, space } from '@/theme/tokens';

/** The frame every sign-in screen shares: belt, big title, a card, a footer link. */
export function AuthShell({ kicker, title, subtitle, children, footer }: { kicker?: string; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <Screen>
      <View style={{ paddingTop: space(10), gap: space(4) }}>
        <Row gap={3}>
          <BeltMark size={30} />
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: c.text }}>BOOKED <Text style={{ color: c.primary }}>IT</Text></Text>
        </Row>
        <View style={{ gap: space(1.5) }}>
          {kicker ? <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.2, color: c.primary, textTransform: 'uppercase' }}>{kicker}</Text> : null}
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 40, lineHeight: 42, color: c.text, textTransform: 'uppercase' }}>{title}</Text>
          {subtitle ? <P muted style={{ fontSize: 16 }}>{subtitle}</P> : null}
        </View>
      </View>
      <View style={{ backgroundColor: c.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: c.border, padding: space(5), gap: space(4) }}>{children}</View>
      {footer ? <View style={{ alignItems: 'center' }}>{footer}</View> : null}
      <Disclaimer />
    </Screen>
  );
}

export function OrDivider({ label = 'or' }: { label?: string }) {
  return (
    <Row gap={3}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
      <P faint style={{ fontSize: 12 }}>{label}</P>
      <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
    </Row>
  );
}

export function GoogleButton({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={busy} style={({ pressed }) => ({ minHeight: 50, borderRadius: radius.md, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(3), opacity: pressed || busy ? 0.85 : 1 })}>
      <Svg width={20} height={20} viewBox="0 0 48 48">
        <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </Svg>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: '#1F1F1F' }}>{busy ? 'Opening Google…' : 'Continue with Google'}</Text>
    </Pressable>
  );
}

export function LinkText({ children, onPress }: { children: React.ReactNode; onPress: () => void }) {
  return <Text onPress={onPress} style={{ fontFamily: font.bodySemi, color: c.primary }}>{children}</Text>;
}
