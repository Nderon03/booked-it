import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { Button, Card, Disclaimer, ErrorText, Input, Label, P, Row, Screen } from '@/components/ui';
import { BeltMark } from '@/components/Logo';
import { c, font, space } from '@/theme/tokens';
import { Text } from 'react-native';

const POINTS: [React.ComponentProps<typeof Ionicons>['name'], string][] = [
  ['flash-outline', 'Call every Raw, SmackDown and PLE before the bell'],
  ['trending-up-outline', 'Bold calls score more — beat your mates, not the odds'],
  ['lock-closed-outline', 'One Lock per card: double or nothing'],
];

/** Email sign-in: a link (and a 6-digit code once custom email templates are set up). */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function send() {
    setBusy(true); setError(null);
    // On the web the email's link brings you straight back here, signed in.
    const emailRedirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true, emailRedirectTo } });
    setBusy(false);
    if (error) setError(error); else setSent(true);
  }
  async function verify() {
    setBusy(true); setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError(error);
  }

  return (
    <Screen>
      <View style={{ paddingTop: space(14), gap: space(5) }}>
        <BeltMark size={50} />
        <View style={{ gap: space(2) }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 56, lineHeight: 56, color: c.text }}>
            BOOKED <Text style={{ color: c.primary }}>IT</Text>
          </Text>
          <P muted style={{ fontSize: 17 }}>The prediction game for WWE fans and their group chats.</P>
        </View>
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
      </View>

      <Card style={{ gap: space(4), marginTop: space(2) }}>
        {!sent ? (
          <>
            <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" onSubmitEditing={send} />
            <Button title="Email me a sign-in link" icon="mail-outline" onPress={send} loading={busy} disabled={!/.+@.+\..+/.test(email)} />
            <P faint style={{ fontSize: 13, textAlign: 'center' }}>No password. New here? This makes your account.</P>
          </>
        ) : (
          <>
            <Row gap={3}>
              <Ionicons name="mail-open-outline" size={26} color={c.gold} />
              <View style={{ flex: 1 }}>
                <Label color={c.gold}>Check your inbox</Label>
                <P>Tap “Sign in” in the email we sent to {email}. It opens BOOKED IT, signed in.</P>
              </View>
            </Row>
            <Input label="Got a 6-digit code instead?" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} placeholder="123456" onSubmitEditing={verify} />
            <Button title="Sign in with code" variant="secondary" onPress={verify} loading={busy} disabled={code.trim().length < 6} />
            <Button title="Use a different email" variant="ghost" small onPress={() => { setSent(false); setCode(''); }} />
          </>
        )}
        <ErrorText error={error} />
      </Card>
      <Disclaimer />
    </Screen>
  );
}
