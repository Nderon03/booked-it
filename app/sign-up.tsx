import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { googleEnabled, resendConfirmation, signInWithGoogle, signUpWithPassword, usernameAvailable } from '@/lib/auth';
import { emailProblem, friendlyAuthError, passwordProblem, passwordStrength, usernameProblem } from '@/lib/validation';
import { Button, ErrorText, Input, P, Row, Strong } from '@/components/ui';
import { AuthShell, GoogleButton, LinkText, OrDivider } from '@/components/AuthShell';
import { c, space } from '@/theme/tokens';

type Check = { state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid'; message?: string };

/** Two quick steps, like Matchday: who you are (name, username), then your login (email, password). */
export default function SignUp() {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const [busy, setBusy] = useState<'go' | 'google' | 'resend' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [existing, setExisting] = useState<string | null>(null);

  // live "is it free?" while typing
  useEffect(() => {
    const problem = usernameProblem(username);
    if (!username) return setCheck({ state: 'idle' });
    if (problem) return setCheck({ state: 'invalid', message: problem });
    setCheck({ state: 'checking', message: 'Checking…' });
    const t = setTimeout(() => {
      usernameAvailable(username).then((ok) => setCheck(ok ? { state: 'available', message: `@${username} is yours` } : { state: 'taken', message: 'That username is taken' })).catch(() => setCheck({ state: 'idle' }));
    }, 350);
    return () => clearTimeout(t);
  }, [username]);

  function next() {
    if (!name.trim()) return setError('Tell us your name');
    if (check.state !== 'available') return setError(check.message ?? usernameProblem(username) ?? 'Pick a username');
    setError(null);
    setStep(2);
  }
  async function submit() {
    const problem = emailProblem(email) ?? passwordProblem(password);
    if (problem) return setError(problem);
    setBusy('go'); setError(null);
    try {
      const r = await signUpWithPassword(email, password, username, name);
      if (r.alreadyRegistered) setExisting(email.trim());
      else if (r.needsConfirmation) setSentTo(email.trim());
    } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(null); }
  }
  async function google() {
    setBusy('google'); setError(null);
    try { await signInWithGoogle(); } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(null); }
  }

  if (existing) {
    return (
      <AuthShell kicker="Already in the ring" title="You have an account." subtitle={`${existing} is already signed up — it’s the same login for BOOKED IT and GRAND PIX. Sign in with that password.`} footer={<P muted>Not you? <LinkText onPress={() => { setExisting(null); setStep(2); }}>Use another email</LinkText></P>}>
        <Button title="Sign in" icon="log-in-outline" onPress={() => router.replace({ pathname: '/sign-in', params: { email: existing } })} />
        <P style={{ textAlign: 'center', fontSize: 14 }}><LinkText onPress={() => router.push('/forgot-password')}>Forgot the password?</LinkText></P>
      </AuthShell>
    );
  }

  if (sentTo) {
    return (
      <AuthShell kicker="One last step" title="Check your email." subtitle={`We sent a confirmation link to ${sentTo}. Tap it and you’re in.`} footer={<P muted>Wrong email? <LinkText onPress={() => { setSentTo(null); setStep(2); }}>Go back</LinkText></P>}>
        <Row gap={3}>
          <Ionicons name="mail-unread-outline" size={26} color={c.gold} />
          <P muted style={{ flex: 1, fontSize: 14 }}>Can’t see it? Check spam or promotions — it can take a minute.</P>
        </Row>
        <Button variant="secondary" icon="refresh" title="Resend the email" loading={busy === 'resend'} onPress={async () => {
          setBusy('resend');
          try { await resendConfirmation(sentTo); } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(null); }
        }} />
        {error ? <ErrorText error={new Error(error)} /> : null}
      </AuthShell>
    );
  }

  const first = name.trim().split(' ')[0];
  const strength = passwordStrength(password);
  return (
    <AuthShell
      kicker={`Step ${step} of 2`}
      title={step === 1 ? 'Make your debut.' : first ? `Nice one, ${first}.` : 'Nearly there.'}
      subtitle={step === 1 ? 'Call every Raw, SmackDown and PLE with your mates. It takes a minute.' : 'Now your login, and you’re in.'}
      footer={<P muted>Already playing? <LinkText onPress={() => router.replace('/sign-in')}>Sign in</LinkText></P>}
    >
      <Row gap={1.5}>{[1, 2].map((n) => <View key={n} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: n <= step ? c.primary : c.border }} />)}</Row>
      {step === 1 ? (
        <>
          {googleEnabled ? (
            <>
              <GoogleButton onPress={google} busy={busy === 'google'} />
              <OrDivider label="or with email" />
            </>
          ) : null}
          <Input label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="e.g. Sam Carter" maxLength={30} />
          <View style={{ gap: space(1.5) }}>
            <Input label="Username" value={username} onChangeText={(v) => setUsername(v.replace(/\s/g, ''))} autoCapitalize="none" autoCorrect={false} placeholder="e.g. samcarter" maxLength={20} onSubmitEditing={next} />
            <P style={{ fontSize: 13, color: check.state === 'available' ? c.good : check.state === 'taken' || check.state === 'invalid' ? c.bad : c.faint }}>
              {check.state === 'available' ? `✓ ${check.message}` : check.message ?? 'How friends find you. Letters, numbers and underscores.'}
            </P>
          </View>
          <Button title="Continue" icon="arrow-forward" onPress={next} />
        </>
      ) : (
        <>
          <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
          <View style={{ gap: space(1.5) }}>
            <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="At least 8 characters, with a number" onSubmitEditing={submit} />
            {password ? (
              <Row gap={1.5}>
                {[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < strength ? (strength >= 3 ? c.good : c.gold) : c.border }} />)}
              </Row>
            ) : null}
          </View>
          <Button title="Create account" onPress={submit} loading={busy === 'go'} />
          <Button variant="ghost" small title="Back" onPress={() => setStep(1)} />
          <P faint style={{ fontSize: 12.5, textAlign: 'center' }}>Signing up as <Strong style={{ fontSize: 12.5 }}>@{username}</Strong></P>
        </>
      )}
      {error ? <ErrorText error={new Error(error)} /> : null}
    </AuthShell>
  );
}
