// DEEP CUT bank builder, in the cloud (where Wikipedia is reachable). Downloads the championship
// pages, builds every question with bank.mjs (the same code as scripts/deepcut/build.mjs) and
// returns the SQL. It writes nothing itself: whoever calls it (the server, with its own key)
// decides whether to run the SQL.
// POST {}  → { sql, people, questions, by, report }
// @ts-ignore plain JS module shared with the command-line builder
import { buildBank, SRC } from './bank.mjs';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const UA = 'BookedItDeepCut/0.2 (fan trivia game; answer lists from championship histories)';

async function isServerKey(token: string): Promise<boolean> {
  if (!token) return false;
  if (token === serviceKey) return true;
  if (!token.startsWith('sb_secret_') && !token.startsWith('eyJ')) return false;
  const res = await fetch(`${url}/auth/v1/admin/users?per_page=1`, { headers: { apikey: token, Authorization: `Bearer ${token}` } }).catch(() => null);
  return !!res && res.ok;
}

async function page(name: string): Promise<string> {
  let last = '';
  for (const wait of [0, 3000, 15000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const res = await fetch(`https://en.wikipedia.org/wiki/${name}`, { headers: { 'User-Agent': UA } }).catch((e) => { last = String(e); return null; });
    if (res?.ok) { const html = await res.text(); if (html.includes('wikitable')) return html; last = 'no tables'; } else if (res) last = `HTTP ${res.status}`;
  }
  throw new Error(`${name}: ${last}`);
}

Deno.serve(async (req) => {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!(await isServerKey(token))) return new Response('forbidden', { status: 403 });
  try {
    const entries = Object.entries(SRC as Record<string, string>);
    const html = new Map<string, string>();
    for (let i = 0; i < entries.length; i += 4) {
      // a few at a time: polite to Wikipedia
      await Promise.all(entries.slice(i, i + 4).map(async ([k, p]) => html.set(k, await page(p))));
    }
    const bank = buildBank((k: string) => { const h = html.get(k); if (!h) throw new Error('missing page ' + k); return h; });
    return new Response(JSON.stringify(bank), { headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
});
