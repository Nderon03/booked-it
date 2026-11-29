import { Platform, Share } from 'react-native';
import * as Linking from 'expo-linking';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { q, rpc } from '@/lib/api';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import type { Person, Results, SubmitResult, Today } from './logic';

export function useDeepCutToday() {
  const { userId } = useAuth();
  return useQuery({ queryKey: ['deepcut', 'today', userId], enabled: !!userId, queryFn: () => rpc<Today>('deepcut_today'), refetchInterval: 5 * 60_000 });
}

/** Every wrestler in the bank, for the type-ahead (loaded once). */
export function useDeepCutPeople() {
  return useQuery({ queryKey: ['deepcut', 'people'], staleTime: Infinity, gcTime: Infinity, queryFn: () => q<Person[]>(supabase.from('deepcut_people').select('id, name, aliases').order('name')) });
}

export function useDeepCutResults(enabled: boolean) {
  const { userId } = useAuth();
  return useQuery({ queryKey: ['deepcut', 'results', userId], enabled: enabled && !!userId, queryFn: () => rpc<Results>('deepcut_results'), refetchInterval: 60_000 });
}

export function useDeepCutSubmit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slot, answer }: { slot: number; answer: string | null }) => rpc<SubmitResult>('deepcut_submit', { p_slot: slot, p_answer: answer }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['deepcut', 'results'] });
    },
  });
}

export function deepCutUrl(): string {
  if (env.appUrl) return `${env.appUrl}/deep-cut`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/deep-cut`;
  return Linking.createURL('/deep-cut');
}

/** Share sheet on phones / supported browsers, otherwise copy. Returns 'copied' when it copied. */
export async function shareMessage(message: string): Promise<'shared' | 'copied'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: object) => Promise<void> }) : null;
    if (nav?.share) { await nav.share({ text: message }).catch(() => {}); return 'shared'; }
    await nav?.clipboard?.writeText(message);
    return 'copied';
  }
  await Share.share({ message });
  return 'shared';
}
