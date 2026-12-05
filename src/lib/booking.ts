/** Book It Yourself: reading and saving (rules in bookingRules.ts). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { q, rpc } from './api';
import { supabase } from './supabase';
import { useAuth } from '@/providers/AuthProvider';
import type { BookableEvent, BookedMatch, BookerRow, BookingPoint } from './bookingRules';

export * from './bookingRules';

export function useBookableEvents() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['bookable', userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: () => rpc<BookableEvent[]>('bookable_events').catch(() => [] as BookableEvent[]),
  });
}

export function useRoster() {
  return useQuery({ queryKey: ['roster'], staleTime: 6 * 3600_000, queryFn: async () => (await rpc<{ name: string }[]>('roster_names')).map((r) => r.name) });
}

export function useMyBooking(showId: string | undefined) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['booking', showId, userId],
    enabled: !!showId && !!userId,
    queryFn: async () => {
      const rows = await q<{ card: BookedMatch[]; updated_at: string }[]>(supabase.from('bookings').select('card, updated_at').eq('show_id', showId!).eq('user_id', userId!));
      return rows[0] ?? null;
    },
  });
}

export function useSaveBooking(showId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (card: BookedMatch[]) => rpc('save_booking', { p_show: showId, p_card: card.map(({ a, b, winner }) => ({ a, b, winner })) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['booking', showId] });
      qc.invalidateQueries({ queryKey: ['booking-points', showId] });
      qc.invalidateQueries({ queryKey: ['bookable'] });
    },
  });
}

/** Each booked match against the real card (yours before the lock, everyone's after). */
export function useBookingPoints(showId: string | undefined) {
  return useQuery({
    queryKey: ['booking-points', showId],
    enabled: !!showId,
    refetchInterval: 120_000,
    queryFn: () => rpc<BookingPoint[]>('booking_points', { p_show: showId }),
  });
}

export function useBookerTable(showId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['booker-table', showId],
    enabled: !!showId && enabled,
    queryFn: () => rpc<BookerRow[]>('booking_table', { p_show: showId }),
  });
}
