-- Autopilot: weekly shows create themselves, WWE.com announcements fill the card, results and
-- storyline update themselves. The admin only answers what the app can't be sure about.

-- ── Shows: auto-managed + cancelled ────────────────────────────────────────────────────────
alter table public.shows
  add column auto_key text unique,                 -- e.g. "raw-2026-11-30" (one per show night, never recreated)
  add column auto_managed boolean not null default false,
  add column source_page text,                     -- WWE.com page, e.g. "/shows/raw/2026-11-30"
  add column cancelled boolean not null default false,
  add column cancel_reason text;

drop policy if exists shows_read on public.shows;
create policy shows_read on public.shows for select to authenticated
  using ((status <> 'draft' and not cancelled) or public.is_admin());

-- ── Weekly schedule (US Eastern, so daylight saving is handled by Postgres) ────────────────
create table public.show_schedule (
  id uuid primary key default gen_random_uuid(),
  kind public.show_kind not null check (kind in ('raw', 'smackdown')),
  weekday int not null check (weekday between 0 and 6), -- 0 = Sunday
  start_local time not null,
  timezone text not null default 'America/New_York',
  duration_minutes int not null default 120 check (duration_minutes between 30 and 360),
  active boolean not null default true
);
alter table public.show_schedule enable row level security;
create policy schedule_read on public.show_schedule for select to authenticated using (true);
create policy schedule_admin on public.show_schedule for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.show_schedule (kind, weekday, start_local, duration_minutes) values
  ('raw', 1, '20:00', 120),        -- Monday 8pm ET
  ('smackdown', 5, '20:00', 120);  -- Friday 8pm ET

-- Create the next p_days of weekly shows (as drafts: players only see a card once it has matches).
create or replace function public.plan_shows(p_days int default 14) returns int
language plpgsql security definer set search_path = public as $$
declare r record; d date; v_start timestamptz; v_key text; n int := 0;
begin
  for r in select * from public.show_schedule where active loop
    for d in select generate_series((now() at time zone r.timezone)::date, (now() at time zone r.timezone)::date + p_days, interval '1 day')::date loop
      continue when extract(dow from d) <> r.weekday;
      v_start := (d + r.start_local) at time zone r.timezone;
      continue when v_start < now();
      v_key := r.kind || '-' || to_char(d, 'YYYY-MM-DD');
      insert into public.shows (kind, title, starts_at, ends_at, auto_key, auto_managed, source_page, status, result_source_urls)
      values (
        r.kind,
        case r.kind when 'raw' then 'Raw' else 'SmackDown' end || ' — ' || to_char(d, 'Dy FMDD Mon'),
        v_start,
        v_start + make_interval(mins => r.duration_minutes),
        v_key, true,
        '/shows/' || r.kind || '/' || to_char(d, 'YYYY-MM-DD'),
        'draft',
        array['https://www.wwe.com/shows/' || r.kind || '/' || to_char(d, 'YYYY-MM-DD') || '/results']
      )
      on conflict (auto_key) do nothing;
      if found then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.plan_shows(int) from public, anon, authenticated;

-- ── Announcements read from WWE.com, waiting for (or auto-added without) the admin ──────────
create table public.match_suggestions (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows (id) on delete cascade,
  source_url text not null,
  headline text not null,
  description text,
  kind text not null check (kind in ('match', 'entrants', 'segment', 'unknown')),
  parsed jsonb,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'auto_added', 'accepted', 'rejected', 'ignored')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (show_id, source_url)
);
alter table public.match_suggestions enable row level security;
create policy suggestions_admin on public.match_suggestions for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.matches
  add column source_url text,
  add column auto boolean not null default false;

-- ── "Send once" log for notifications (new card, reminder, admin alerts) ────────────────────
create table public.notification_log (
  key text primary key,
  sent_at timestamptz not null default now()
);
alter table public.notification_log enable row level security; -- service role only

-- ── Storyline follows the results ─────────────────────────────────────────────────────────
alter table public.storyline add column auto boolean not null default false;
