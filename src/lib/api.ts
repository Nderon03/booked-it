import { supabase } from './supabase';

const FRIENDLY: Record<string, string> = {
  picks_locked: 'Picks for this show are closed.',
  picks_not_open: 'Picks for this card are not open yet.',
  invalid_code: 'That invite code does not exist.',
  not_lockable: 'You can’t put your Lock on this question.',
  too_many_groups: 'You’re in the maximum number of groups.',
  group_full: 'That group is full.',
  not_signed_in: 'Please sign in again.',
  picks_incomplete: 'Pick every question first, then confirm.',
  pick_surprise_first: 'Choose “surprise entrant” first.',
  answer_first: 'Answer the question first to see every answer.',
  already_answered: 'You’ve already answered this one. On to the next.',
  not_friends: 'You can only battle your friends.',
  not_connected: 'You can only react to friends and people in your groups.',
  not_locked_yet: 'You can react once it’s locked.',
  already_battling: 'You’ve already got a battle on this week.',
  friend_busy: 'They’ve already got a battle on this week. Pick someone else.',
  booking_closed: 'Booking for this event has closed.',
  invalid_booking: 'Check your booking: each match needs two different sides, and no match twice.',
  not_bookable: 'Only premium live events can be booked.',
  question_not_found: 'That question has gone. Pull down to refresh.',
};

export class AppError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export function toAppError(e: unknown): AppError {
  const err = e as { message?: string; code?: string };
  const msg = err?.message ?? 'Something went wrong';
  const key = Object.keys(FRIENDLY).find((k) => msg.includes(k));
  return new AppError(key ?? err?.code ?? 'error', key ? FRIENDLY[key] : msg);
}

/** `schema` reaches a function in another schema of the shared project (e.g. 'public' for Sports Brain). */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>, opts?: { schema?: string }): Promise<T> {
  const { data, error } = await (opts?.schema ? supabase.schema(opts.schema) : supabase).rpc(fn, args ?? {});
  if (error) throw toAppError(error);
  return data as T;
}

export async function q<T = unknown>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw toAppError(error);
  return data as T;
}

export async function invoke<T = unknown>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const payload = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new AppError(payload?.error?.code ?? 'error', payload?.error?.message ?? error.message);
  }
  return data as T;
}
