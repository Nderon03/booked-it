// Results + settlement for a show. Thin I/O around the pure game code in ../_shared/game.
//
// POST { show_id, action }   (admin JWT, or the service-role key for the scheduler)
//   action "preview" — where every question stands (settled / waiting / needs you), writes nothing
//   action "collect" — read the show's results pages, store each source's answers as reports
//   action "settle"  — publish answers + scores if every question is resolved (and cool-down passed)
//   action "auto"    — scheduler: collect + settle every show that ended in the last 24h
//   force: true      — skip the cool-down (admin only)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { collect, settle, isServerKey } from '../_shared/io.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (code: string, message: string, status = 400) => json({ error: { code, message } }, status);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  let actor: string | null = null;
  if (!(await isServerKey(token, url, serviceKey))) {
    const { data: u } = await db.auth.getUser(token);
    if (!u.user) return fail('unauthorised', 'Sign in first', 401);
    const { data: p } = await db.from('profiles').select('is_admin').eq('id', u.user.id).single();
    if (!p?.is_admin) return fail('forbidden', 'Admins only', 403);
    actor = u.user.id;
  }

  const body = await req.json().catch(() => ({}));
  const action = body.action ?? 'preview';
  try {
    if (action === 'auto') {
      const since = new Date(Date.now() - 24 * 3600_000).toISOString();
      const { data: shows } = await db.from('shows').select('id').eq('status', 'published').lte('ends_at', new Date().toISOString()).gte('ends_at', since);
      const results: unknown[] = [];
      for (const s of shows ?? []) {
        await collect(db, s.id);
        results.push({ show_id: s.id, ...(await settle(db, s.id, null, false, true)) });
      }
      return json({ results });
    }
    if (!body.show_id) return fail('bad_request', 'show_id is required');
    if (action === 'collect') return json(await collect(db, body.show_id));
    if (action === 'preview') return json(await settle(db, body.show_id, actor, !!body.force, false));
    if (action === 'settle') return json(await settle(db, body.show_id, actor, !!body.force, true));
    return fail('bad_request', `Unknown action ${action}`);
  } catch (e) {
    return fail('server_error', String((e as Error).message ?? e), 500);
  }
});
