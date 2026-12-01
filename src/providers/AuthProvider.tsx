import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { q } from '@/lib/api';
import { PROFILE_COLUMNS, type Profile } from '@/lib/types';

interface AuthCtx {
  session: Session | null;
  userId: string | null;
  profile: Profile | null;
  profileError: unknown;
  initialising: boolean;
  refreshProfile: () => Promise<unknown>;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initialising, setInitialising] = useState(true);
  const qc = useQueryClient();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session)).finally(() => setInitialising(false));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_OUT') qc.clear();
      if (event === 'PASSWORD_RECOVERY') router.replace('/reset-password'); // opened from the reset email
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  const userId = session?.user.id ?? null;
  const profile = useQuery({
    queryKey: ['profile', userId],
    enabled: !!userId,
    queryFn: () => q<Profile>(supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId!).single()),
  });

  const value = useMemo<AuthCtx>(() => ({
    session,
    userId,
    profile: profile.data ?? null,
    profileError: profile.error,
    initialising: initialising || (!!userId && profile.isLoading),
    refreshProfile: () => profile.refetch(),
    signOut: async () => { await supabase.auth.signOut(); },
  }), [session, userId, profile, initialising]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
