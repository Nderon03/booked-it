import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Button, Card, Disclaimer, ErrorText, H1, Input, P, Screen } from '@/components/ui';
import { c, space } from '@/theme/tokens';

/** Email + 6-digit code. No passwords to forget, works the same on web and phones. */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function send() {
    setBusy(true); setError(null);
    // The email holds a sign-in link (and a 6-digit code too, once custom email templates are set up).
    // On the web the link brings you straight back here, signed in.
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
      <View style={{ paddingTop: space(16), gap: space(2) }}>
        <H1 style={{ fontSize: 52, color: c.primary }}>BOOKED IT</H1>
        <P style={{ fontSize: 18 }}>Unofficial WWE predictions — Raw · SmackDown · PLEs.</P>
        <P muted>Call the card before the bell. Beat your mates. Bold calls score more.</P>
      </View>
      <Card>
        {!sent ? (
          <>
            <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" onSubmitEditing={send} />
            <Button title="Email me a sign-in link" onPress={send} loading={busy} disabled={!/.+@.+\..+/.test(email)} />
          </>
        ) : (
          <>
            <P muted>Check your email ({email}) and tap “Sign in” — it opens BOOKED IT signed in. If your email shows a 6-digit code instead, type it below.</P>
            <Input label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} placeholder="123456" onSubmitEditing={verify} />
            <Button title="Sign in with code" variant="secondary" onPress={verify} loading={busy} disabled={code.trim().length < 6} />
            <Button title="Use a different email" variant="ghost" onPress={() => { setSent(false); setCode(''); }} />
          </>
        )}
        <ErrorText error={error} />
      </Card>
      <Disclaimer />
    </Screen>
  );
}
