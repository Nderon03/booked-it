import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { googleEnabled, sendSignInLink, signInWithGoogle } from '@/lib/auth';
import { Button, Card, Disclaimer, ErrorText, Input, P, Row, Screen, Strong } from '@/components/ui';
import { BeltMark } from '@/components/Logo';
import { c, font, radius, space } from '@/theme/tokens';

const POINTS: [React.ComponentProps<typeof Ionicons>['name'], string][] = [
  ['flash-outline', 'Call every Raw, SmackDown and PLE before the bell'],
  ['trending-up-outline', 'Bold calls score more — beat your mates, not the odds'],
  ['briefcase-outline', 'Climb the ladder, earn badges, hold the group title'],
];

/** One screen: Continue with Google, or get a sign-in link by email. No passwords, no codes. */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState<'email' | 'google' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendLink() {
    setBusy('email'); setError(null);
    try {
      await sendSignInLink(email);
      setSentTo(email.trim());
      setCooldown(60);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }
  async function google() {
    setBusy('google'); setError(null);
    try { await signInWithGoogle(); } catch (e) { setError(e); } finally { setBusy(null); }
  }

  return (
    <Screen>
      <View style={{ paddingTop: space(12), gap: space(5) }}>
        <BeltMark size={46} />
        <View style={{ gap: space(2) }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 54, lineHeight: 54, color: c.text }}>
            BOOKED <Text style={{ color: c.primary }}>IT</Text>
          </Text>
          <P muted style={{ fontSize: 17 }}>The prediction game for WWE fans and their group chats.</P>
        </View>
        {!sentTo ? (
          <View style={{ gap: space(2.5) }}>
            {POINTS.map(([icon, text]) => (
              <Row key={text} gap={3}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={icon} size={16} color={c.primary} />
                </View>
                <P style={{ flex: 1 }}>{text}</P>
              </Row>
            ))}
          </View>
        ) : null}
      </View>

      {sentTo ? (
        <Card style={{ alignItems: 'center', gap: space(3), paddingVertical: space(7) }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.goldSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="mail-unread-outline" size={30} color={c.gold} />
          </View>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: c.text }}>CHECK YOUR EMAIL</Text>
          <P muted style={{ textAlign: 'center', maxWidth: 330 }}>
            We sent a sign-in link to <Strong>{sentTo}</Strong>. Tap it on this device and you’re in.
          </P>
          <P faint style={{ textAlign: 'center', fontSize: 13 }}>Can’t see it? Check spam or promotions — it can take a minute.</P>
          <Row gap={2} style={{ marginTop: space(2) }}>
            <Button small variant="secondary" icon="refresh" title={cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend link'} disabled={cooldown > 0} loading={busy === 'email'} onPress={sendLink} />
            <Button small variant="ghost" title="Different email" onPress={() => { setSentTo(null); setError(null); }} />
          </Row>
          <ErrorText error={error} />
        </Card>
      ) : (
        <Card style={{ gap: space(4), marginTop: space(1) }}>
          {googleEnabled ? (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={google}
                disabled={busy !== null}
                style={({ pressed }) => ({ minHeight: 50, borderRadius: radius.md, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(3), opacity: pressed || busy === 'google' ? 0.85 : 1 })}
              >
                <GoogleG />
                <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: '#1F1F1F' }}>{busy === 'google' ? 'Opening Google…' : 'Continue with Google'}</Text>
              </Pressable>
              <Row gap={3}>
                <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
                <P faint style={{ fontSize: 12 }}>or with email</P>
                <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
              </Row>
            </>
          ) : null}
          <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" onSubmitEditing={sendLink} />
          <Button title="Email me a sign-in link" icon="mail-outline" onPress={sendLink} loading={busy === 'email'} disabled={!/.+@.+\..+/.test(email)} />
          <P faint style={{ fontSize: 13, textAlign: 'center' }}>No password. New here? This creates your account.</P>
          <ErrorText error={error} />
        </Card>
      )}
      <Disclaimer />
    </Screen>
  );
}

/** Google's "G", drawn to their published colours (brand guidelines allow it on sign-in buttons). */
function GoogleG() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}
