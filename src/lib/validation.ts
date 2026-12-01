/** Sign-up / sign-in rules — the same ones the database enforces (usernames) and Supabase Auth expects. */
export const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

export function usernameProblem(u: string): string | null {
  if (!u) return 'Pick a username';
  if (u.length < 3) return 'At least 3 characters';
  if (u.length > 20) return '20 characters at most';
  if (!USERNAME_RE.test(u)) return 'Letters, numbers and underscores only';
  return null;
}

export function emailProblem(e: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()) ? null : 'Enter a valid email address';
}

export function passwordProblem(p: string): string | null {
  if (p.length < 8) return 'At least 8 characters';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'Use letters and at least one number';
  return null;
}

/** 0–4, for the strength bar. */
export function passwordStrength(p: string): number {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return s;
}

/** Supabase Auth's messages → plain English. */
export function friendlyAuthError(e: unknown): string {
  const m = ((e as { message?: string })?.message ?? String(e)).toLowerCase();
  if (m.includes('invalid login credentials')) return 'That email and password don’t match. Try again or reset your password.';
  if (m.includes('email not confirmed')) return 'Confirm your email first — check your inbox for the link we sent.';
  if (m.includes('user already registered') || m.includes('already been registered')) return 'You already have an account with that email — it’s the same login as GRAND PIX. Sign in instead.';
  if (m.includes('password should be') || m.includes('weak password')) return 'Choose a stronger password: at least 8 characters with letters and a number.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many tries — wait a minute and try again.';
  if (m.includes('provider is not enabled')) return 'Google sign-in isn’t switched on yet.';
  if (m.includes('same password')) return 'That’s your current password — pick a new one.';
  if (m.includes('network') || m.includes('fetch')) return 'Can’t reach the server — check your connection.';
  return (e as Error)?.message ?? 'Something went wrong — try again.';
}
