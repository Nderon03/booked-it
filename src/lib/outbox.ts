/**
 * Offline-safe picks. If a pick can't reach the server because you're offline, it waits here (on
 * this device) and goes as soon as you're back: when the connection returns, when the app comes
 * back to the front, or on a retry every 20 seconds. A later change to the same pick replaces the
 * waiting one. If the server says no when it arrives (it kicked off while you were offline), you're
 * told, and it's dropped. The core is pure and tested (see __tests__/outbox.test.ts).
 */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addItem, drain, type OutboxFailure, type OutboxItem } from './outboxCore';

export { isOffline, type OutboxItem, type OutboxFailure } from './outboxCore';

const STORE = 'outbox.v1';

// ── the store ────────────────────────────────────────────────────────────────────────────────
let items: OutboxItem[] = [];
let failures: OutboxFailure[] = [];
let loaded = false;
let flushing = false;
let snapshot = { items, failures };
const listeners = new Set<() => void>();
const emit = () => { snapshot = { items, failures }; listeners.forEach((l) => l()); };
const persist = () => AsyncStorage.setItem(STORE, JSON.stringify(items)).catch(() => {});

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(STORE);
    const saved = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
    for (const i of saved) items = addItem(items, i);
    emit();
  } catch { /* nothing saved */ }
}

/** Keep a pick for later. */
export async function enqueue(item: Omit<OutboxItem, 'at'>) {
  await load();
  items = addItem(items, { ...item, at: Date.now() });
  emit();
  await persist();
}

/** Is anything of theirs still waiting? (New picks then queue behind it, to keep the order.) */
export async function waiting(user: string, key?: string): Promise<boolean> {
  await load();
  return items.some((i) => i.user === user && (!key || i.key === key));
}

/** A pick went straight through: anything older for it that's waiting is out of date. */
export function settle(key: string) {
  if (!items.some((i) => i.key === key)) return;
  items = items.filter((i) => i.key !== key);
  emit();
  persist();
}

export async function flush(user: string | null, send: (fn: string, args: Record<string, unknown>) => Promise<unknown>): Promise<number> {
  await load();
  if (!user || flushing || !items.length) return 0;
  flushing = true;
  try {
    const before = items;
    const r = await drain(before, user, send);
    // anything added while we were sending stays
    const added = items.filter((i) => !before.includes(i));
    items = added.reduce(addItem, r.left);
    if (r.failed.length) failures = [...failures, ...r.failed];
    emit();
    await persist();
    return r.sent.length;
  } finally { flushing = false; }
}

export function dismissFailures() { failures = []; emit(); }

export function useOutboxState() {
  useEffect(() => { load(); }, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => snapshot, () => snapshot);
}

/** Mount once: sends what's waiting when you're back online, the app returns, or every 20s. */
export function useOutboxSender(user: string | null, send: (fn: string, args: Record<string, unknown>) => Promise<unknown>, onSent: () => void) {
  const { items: waiting } = useOutboxState();
  const pending = waiting.length > 0;
  useEffect(() => {
    if (!user) return;
    const go = () => { flush(user, send).then((n) => { if (n) onSent(); }).catch(() => {}); };
    go();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') go(); });
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    if (web) window.addEventListener('online', go);
    const timer = pending ? setInterval(go, 20_000) : null;
    return () => { sub.remove(); if (web) window.removeEventListener('online', go); if (timer) clearInterval(timer); };
  }, [user, send, onSent, pending]);
}
