import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { googleEnabled, signInWithGoogle, signInWithPassword } from '@/lib/auth';
import { emailProblem, friendlyAuthError } from '@/lib/validation';
import { Button, ErrorText, Input, P } from '@/components/ui';
import { AuthShell, GoogleButton, LinkText, OrDivider } from '@/components/AuthShell';

export default function SignIn() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'pw' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (emailProblem(email)) return setError(emailProblem(email));
    if (!password) return setError('Enter your password');
    setBusy('pw'); setError(null);
    try { await signInWithPassword(email, password); } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(null); }
  }
  async function google() {
    setBusy('google'); setError(null);
    try { await signInWithGoogle(); } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(null); }
  }

  return (
    <AuthShell
      kicker="Welcome back"
      title="Back to the ring."
      subtitle="Play GRAND PIX? It’s the same login — sign in with it."
      footer={<P muted>New to BOOKED IT? <LinkText onPress={() => router.replace('/sign-up')}>Create an account</LinkText></P>}
    >
      {googleEnabled ? (
        <>
          <GoogleButton onPress={google} busy={busy === 'google'} />
          <OrDivider label="or with email" />
        </>
      ) : null}
      <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
      <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" placeholder="Your password" onSubmitEditing={submit} />
      <Button title="Sign in" onPress={submit} loading={busy === 'pw'} />
      <P style={{ textAlign: 'center', fontSize: 14 }}><LinkText onPress={() => router.push('/forgot-password')}>Forgot your password?</LinkText></P>
      {error ? <ErrorText error={new Error(error)} /> : null}
    </AuthShell>
  );
}
