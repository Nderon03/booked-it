/** The pure part of the outbox (see outbox.ts): no React Native, so it's tested directly. */
export interface OutboxItem {
  /** one per pick: a newer one with the same key replaces it */
  key: string;
  /** whose pick it is: only sent while they're signed in */
  user: string;
  fn: string;
  args: Record<string, unknown>;
  /** what it is, for the banner: "Arsenal v Chelsea" */
  label: string;
  at: number;
}
export interface OutboxFailure { key: string; label: string; message: string }

/** A network failure (worth waiting and retrying), not the server saying no. */
export function isOffline(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && (navigator as { onLine?: boolean }).onLine === false) return true;
  const msg = String((e as { message?: string })?.message ?? e ?? '');
  return /failed to fetch|network request failed|networkerror|load failed|fetch failed|network error|offline/i.test(msg);
}

/** Add (or replace by key), keeping the order things were done in. */
export function addItem(list: OutboxItem[], item: OutboxItem): OutboxItem[] {
  return [...list.filter((i) => i.key !== item.key), item];
}

/**
 * Send what's waiting, in order. Stops at the first network failure (still offline: keep the rest);
 * a refusal drops that one and records why.
 */
export async function drain(list: OutboxItem[], user: string, send: (fn: string, args: Record<string, unknown>) => Promise<unknown>): Promise<{ left: OutboxItem[]; sent: OutboxItem[]; failed: OutboxFailure[] }> {
  const left: OutboxItem[] = [];
  const sent: OutboxItem[] = [];
  const failed: OutboxFailure[] = [];
  let offline = false;
  for (const item of list) {
    if (offline || item.user !== user) { left.push(item); continue; }
    try {
      await send(item.fn, item.args);
      sent.push(item);
    } catch (e) {
      if (isOffline(e)) { offline = true; left.push(item); }
      else failed.push({ key: item.key, label: item.label, message: String((e as { message?: string })?.message ?? e) });
    }
  }
  return { left, sent, failed };
}

