/**
 * Who is holding a Money in the Bank briefcase right now, from Wikipedia's
 * "List of Money in the Bank ladder matches" — its cash-in tables list every case holder, and the
 * current one has no cash-in date yet. Autopilot adds holders it finds; a briefcase is retired
 * by a settled cash-in (storyline.ts) or when Wikipedia shows it was used.
 */
import { col, tables } from './wikitable.ts';

export const MITB_LIST_URL = 'https://en.wikipedia.org/wiki/List_of_Money_in_the_Bank_ladder_matches';

export type Holder = { name: string; briefcase: "men's" | "women's" };

/** null = the page didn't look right (change nothing). */
export function currentHolders(html: string): { holders: Holder[]; cashedIn: number } | null {
  const ts = tables(html).filter((t) => col(t.rows, /^Case Holder/i) >= 0);
  if (!ts.length) return null;
  const holders: Holder[] = [];
  let cashedIn = 0;
  for (const t of ts) {
    const hi = col(t.rows, /^Case Holder/i);
    const di = col(t.rows, /^Date/i);
    const ci = col(t.rows, /^Championship/i);
    if (hi < 0 || di < 0) continue;
    const women = /women/i.test(t.heading);
    for (const r of t.rows) {
      const h = r[hi];
      if (!h || h.th || !h.text) continue;
      const pending = !r[di]?.text && !(ci >= 0 && r[ci]?.text);
      if (pending) {
        const name = (h.links[0]?.text || h.text).split('\n')[0].trim();
        if (name) holders.push({ name, briefcase: women ? "women's" : "men's" });
      } else cashedIn++;
    }
  }
  if (cashedIn < 20 || holders.length > 4) return null; // not the page we expect
  return { holders, cashedIn };
}

const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');

/** What to change in the storyline table: add new holders; retire auto-added ones Wikipedia no longer lists. */
export function holderChanges(found: Holder[], active: { id: string; holder: string; title: string; auto?: boolean | null }[]) {
  const add = found.filter((f) => !active.some((a) => same(a.holder, f.name)));
  const retire = active.filter((a) => a.auto && !found.some((f) => same(a.holder, f.name))).map((a) => a.id);
  return { add, retire };
}
