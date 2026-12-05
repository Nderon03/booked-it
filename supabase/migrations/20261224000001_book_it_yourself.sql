-- Book It Yourself: before a premium live event, draft the card you think WWE will run (up to
-- eight matches and who wins each). When WWE announces the real card, every booked match that
-- turns up scores, but only if you booked it before WWE announced it:
--   +3  the match is on the real card (each booked side matches a different real side by a name)
--   +2  and you had the right winner
-- Its own table per event (the "Booker" table); season points are untouched.
-- Additive: one column on matches, one new table, functions.

-- when a match first appeared on the card (rows from before today count as announced now)
alter table public.matches add column if not exists announced_at timestamptz not null default now();

-- a match whose wrestlers change counts as newly announced (booking the new matchup after the
-- first announcement shouldn't score)
create or replace function public.match_reannounced() returns trigger language plpgsql as $$
begin
  if new.sides is distinct from old.sides then new.announced_at := now(); end if;
  return new;
end $$;
drop trigger if exists match_reannounced on public.matches;
create trigger match_reannounced before update of sides on public.matches for each row execute function public.match_reannounced();

create table if not exists public.bookings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  show_id uuid not null references public.shows (id) on delete cascade,
  -- [{ "a": ["Name"], "b": ["Name", "Name"], "winner": "a" | "b" | null, "at": "<when you booked this match>" }]
  card jsonb not null default '[]' check (jsonb_typeof(card) = 'array' and jsonb_array_length(card) <= 8),
  updated_at timestamptz not null default now(),
  primary key (user_id, show_id)
);
alter table public.bookings enable row level security;
-- yours always; everyone's once the event has locked
create policy bookings_read on public.bookings for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or exists (select 1 from public.shows s where s.id = show_id and s.locks_at <= now()));
revoke insert, update, delete on public.bookings from anon, authenticated;

-- "Cody Rhodes" → "cody rhodes"
create or replace function public.booking_name(p text) returns text
language sql immutable as $$ select lower(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g')) $$;

-- one side's names, tidied and sorted, so the same matchup is recognised however it was typed
create or replace function public.booking_side(p jsonb) returns text
language sql immutable as $$
  select coalesce(string_agg(n, '&' order by n), '') from (select distinct public.booking_name(x) n from jsonb_array_elements_text(coalesce(p, '[]')) x) t where n <> ''
$$;

create or replace function public.save_booking(p_show uuid, p_card jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  s record;
  prev jsonb;
  e jsonb;
  side text;
  out jsonb := '[]';
  k text;
  seen text[] := '{}';
  v_at text;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select id, kind, status, locks_at, cancelled into s from public.shows where id = p_show;
  if s.id is null or s.kind <> 'ple' then raise exception 'not_bookable' using errcode = 'P0002'; end if;
  if now() >= s.locks_at or s.status = 'settled' or s.cancelled then raise exception 'booking_closed' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_card) <> 'array' or jsonb_array_length(p_card) > 8 then raise exception 'invalid_booking' using errcode = '22023'; end if;
  select card into prev from public.bookings where user_id = v_uid and show_id = p_show;

  for e in select * from jsonb_array_elements(p_card) loop
    foreach side in array array['a', 'b'] loop
      if jsonb_typeof(e -> side) <> 'array' or jsonb_array_length(e -> side) not between 1 and 6
         or exists (select 1 from jsonb_array_elements(e -> side) x where jsonb_typeof(x) <> 'string' or length(btrim(x #>> '{}')) not between 1 and 40) then
        raise exception 'invalid_booking' using errcode = '22023';
      end if;
    end loop;
    if coalesce(e ->> 'winner', 'a') not in ('a', 'b') then raise exception 'invalid_booking' using errcode = '22023'; end if;
    k := least(public.booking_side(e -> 'a'), public.booking_side(e -> 'b')) || '|' || greatest(public.booking_side(e -> 'a'), public.booking_side(e -> 'b'));
    if public.booking_side(e -> 'a') = public.booking_side(e -> 'b') or k = any (seen) then raise exception 'invalid_booking' using errcode = '22023'; end if;
    seen := seen || k;
    -- keep the time you first booked this matchup (changing the winner doesn't reset it)
    select x ->> 'at' into v_at from jsonb_array_elements(coalesce(prev, '[]')) x
      where least(public.booking_side(x -> 'a'), public.booking_side(x -> 'b')) || '|' || greatest(public.booking_side(x -> 'a'), public.booking_side(x -> 'b')) = k limit 1;
    out := out || jsonb_build_array(jsonb_build_object(
      'a', (select jsonb_agg(btrim(x)) from jsonb_array_elements_text(e -> 'a') x),
      'b', (select jsonb_agg(btrim(x)) from jsonb_array_elements_text(e -> 'b') x),
      'winner', e -> 'winner',
      'at', coalesce(v_at::timestamptz, now())));
  end loop;

  insert into public.bookings (user_id, show_id, card, updated_at) values (v_uid, p_show, out, now())
  on conflict (user_id, show_id) do update set card = excluded.card, updated_at = now();
end $$;

-- Each booked match against the real card. Everyone's once the event has locked; before that, yours.
create or replace function public.booking_points(p_show uuid)
returns table (user_id uuid, idx int, match_key text, on_card boolean, early boolean, winner_right boolean, points int)
language sql stable security definer set search_path = public, extensions as $$
  with b as (
    select bk.user_id, (e.ord - 1)::int idx, e.v
    from public.bookings bk cross join lateral jsonb_array_elements(bk.card) with ordinality e(v, ord)
    where bk.show_id = p_show
      and (bk.user_id = auth.uid() or public.is_admin() or exists (select 1 from public.shows s where s.id = p_show and s.locks_at <= now()))
  ),
  real as (
    select m.key, m.announced_at, m.sides, m.sort from public.matches m
    where m.show_id = p_show and m.stipulation <> 'rumble' and jsonb_array_length(m.sides) >= 2
  ),
  hit as (
    select b.user_id, b.idx, b.v, r.key, r.announced_at, r.sort
    from b left join lateral (
      select r.* from real r
      where exists (
        select 1 from jsonb_array_elements(r.sides) with ordinality i(sa, ia), jsonb_array_elements(r.sides) with ordinality j(sb, jb)
        where ia <> jb
          and exists (select 1 from jsonb_array_elements_text(sa -> 'names') n, jsonb_array_elements_text(b.v -> 'a') y where public.booking_name(n) = public.booking_name(y))
          and exists (select 1 from jsonb_array_elements_text(sb -> 'names') n, jsonb_array_elements_text(b.v -> 'b') y where public.booking_name(n) = public.booking_name(y))
      )
      order by r.sort limit 1
    ) r on true
  ),
  -- one real match counts once per person (the first booking that found it)
  firsts as (
    select distinct on (h.user_id, coalesce(h.key, h.idx::text)) h.* from hit h order by h.user_id, coalesce(h.key, h.idx::text), h.idx
  ),
  scored as (
    select f.user_id, f.idx, f.key,
      f.key is not null as on_card,
      f.key is not null and (f.v ->> 'at')::timestamptz < f.announced_at as early,
      f.key is not null and (f.v ->> 'winner') is not null and exists (
        select 1 from public.questions qu join public.options o on o.id = any (qu.correct_option_ids)
        where qu.show_id = p_show and qu.key = f.key || ':winner' and qu.status = 'settled'
          and exists (select 1 from jsonb_array_elements_text(f.v -> (f.v ->> 'winner')) y where position(public.booking_name(y) in public.booking_name(o.label)) > 0)
          and not exists (select 1 from jsonb_array_elements_text(f.v -> (case f.v ->> 'winner' when 'a' then 'b' else 'a' end)) y where position(public.booking_name(y) in public.booking_name(o.label)) > 0)
      ) as winner_right
    from firsts f
  )
  select h.user_id, h.idx, s.key, coalesce(s.on_card, false), coalesce(s.early, false), coalesce(s.early and s.winner_right, false),
    case when s.early then 3 + case when s.winner_right then 2 else 0 end else 0 end
  from hit h left join scored s on s.user_id = h.user_id and s.idx = h.idx
  order by h.user_id, h.idx
$$;

-- The Booker table for an event.
create or replace function public.booking_table(p_show uuid)
returns table (user_id uuid, display_name text, points int, on_card int, winners int, booked int)
language sql stable security definer set search_path = public, extensions as $$
  select bp.user_id, pr.display_name, sum(bp.points)::int, count(*) filter (where bp.early)::int, count(*) filter (where bp.winner_right)::int, count(*)::int
  from public.booking_points(p_show) bp join public.profiles pr on pr.id = bp.user_id
  group by bp.user_id, pr.display_name
  order by 3 desc, 4 desc, 2
$$;

-- Names for the booking form: everyone on a card in the last year, and current champions.
create or replace function public.roster_names() returns table (name text)
language sql stable security definer set search_path = public, extensions as $$
  select distinct btrim(n) from public.matches m join public.shows s on s.id = m.show_id
    cross join lateral jsonb_array_elements(m.sides) sd cross join lateral jsonb_array_elements_text(sd -> 'names') n
  where s.status <> 'draft' and s.kind <> 'futures' and s.starts_at > now() - interval '365 days' and btrim(n) <> ''
  union
  select distinct btrim(holder) from public.storyline where active and kind = 'champion'
  order by 1
$$;

-- Events you can book: the premium live events coming up (even before their card is out).
create or replace function public.bookable_events()
returns table (id uuid, title text, starts_at timestamptz, locks_at timestamptz, announced int, booked int, ple_series text)
language sql stable security definer set search_path = public, extensions as $$
  select s.id, s.title, s.starts_at, s.locks_at,
    (select count(*)::int from public.matches m where m.show_id = s.id and m.stipulation <> 'rumble'),
    coalesce((select jsonb_array_length(b.card) from public.bookings b where b.show_id = s.id and b.user_id = auth.uid()), 0),
    s.ple_series
  from public.shows s
  where s.kind = 'ple' and not s.cancelled and s.status <> 'settled'
    and s.ends_at > now() - interval '2 days' and s.starts_at < now() + interval '60 days'
  order by s.starts_at
$$;

revoke execute on function public.save_booking(uuid, jsonb), public.booking_points(uuid), public.booking_table(uuid), public.roster_names(), public.bookable_events() from public, anon;
grant execute on function public.save_booking(uuid, jsonb), public.booking_points(uuid), public.booking_table(uuid), public.roster_names(), public.bookable_events() to authenticated, service_role;
grant select on public.bookings to authenticated;
