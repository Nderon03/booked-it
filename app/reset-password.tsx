import React, { useState } from 'react';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { friendlyAuthError, passwordProblem } from '@/lib/validation';
import { Button, ErrorText, Input } from '@/components/ui';
import { AuthShell } from '@/components/AuthShell';
import { useAuth } from '@/providers/AuthProvider';

/** Opened from the reset email: choose a new password. */
export default function ResetPassword() {
  const { session } = useAuth();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    const problem = passwordProblem(password) ?? (password !== again ? 'The two passwords don’t match' : null);
    if (problem) return setError(problem);
    setBusy(true); setError(null);
    const { error: e } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (e) return setError(friendlyAuthError(e));
    router.replace('/');
  }
  if (!session) {
    return (
      <AuthShell kicker="Password reset" title="Link expired." subtitle="That reset link has expired or was already used. Ask for a new one.">
        <Button title="Send a new link" onPress={() => router.replace('/forgot-password')} />
      </AuthShell>
    );
  }
  return (
    <AuthShell kicker="Password reset" title="New password." subtitle="Choose a new password for your account.">
      <Input label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="At least 8 characters, with a number" />
      <Input label="Type it again" value={again} onChangeText={setAgain} secureTextEntry autoComplete="new-password" onSubmitEditing={save} />
      <Button title="Save and sign in" onPress={save} loading={busy} />
      {error ? <ErrorText error={new Error(error)} /> : null}
    </AuthShell>
  );
}
