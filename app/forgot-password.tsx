import React, { useState } from 'react';
import { router } from 'expo-router';
import { sendPasswordReset } from '@/lib/auth';
import { emailProblem, friendlyAuthError } from '@/lib/validation';
import { Button, ErrorText, Input, P } from '@/components/ui';
import { AuthShell, LinkText } from '@/components/AuthShell';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send() {
    if (emailProblem(email)) return setError(emailProblem(email));
    setBusy(true); setError(null);
    try { await sendPasswordReset(email); setSent(true); } catch (e) { setError(friendlyAuthError(e)); } finally { setBusy(false); }
  }
  return (
    <AuthShell
      kicker="Password reset"
      title={sent ? 'Check your email.' : 'Forgot it?'}
      subtitle={sent ? `If ${email.trim()} has an account, a reset link is on its way.` : 'Enter your email and we’ll send you a link to set a new password.'}
      footer={<P muted><LinkText onPress={() => router.replace('/sign-in')}>Back to sign in</LinkText></P>}
    >
      {!sent ? (
        <>
          <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" onSubmitEditing={send} />
          <Button title="Send reset link" icon="mail-outline" onPress={send} loading={busy} />
        </>
      ) : (
        <Button variant="secondary" title="Send it again" onPress={send} loading={busy} />
      )}
      {error ? <ErrorText error={new Error(error)} /> : null}
    </AuthShell>
  );
}
