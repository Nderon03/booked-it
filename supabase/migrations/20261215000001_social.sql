-- Social round: confirm your picks, name your surprise entrant, DEEP CUT weekly league and stats.

-- ── A surprise-entrant guess ("Unannounced / surprise" + the name you typed) ─────────────────
-- Shown to your group after the lock, just for bragging: surprise names can be anyone (NXT, TNA,
-- a legend), so the points come from the "surprise" option itself, never from matching a name.
alter table public.picks add column called_name text check (called_name is null or char_length(called_name) between 1 and 60);

create or replace function public.call_surprise(p_question uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if exists (select 1 from public.questions qu join public.shows s on s.id = qu.show_id where qu.id = p_question and now() >= s.locks_at) then
    raise exception 'picks_locked' using errcode = 'P0001';
  end if;
  update public.picks p set called_name = nullif(left(trim(p_name), 60), '')
  where p.user_id = v_uid and p.question_id = p_question
    and exists (select 1 from public.options o where o.id = p.option_id and o.is_catch_all);
  if not found then raise exception 'pick_surprise_first' using errcode = '22023'; end if;
end $$;

-- changing to a named option drops the old surprise guess
create or replace function public.picks_clear_called() returns trigger language plpgsql as $$
begin
  if new.option_id is distinct from old.option_id then new.called_name := null; end if;
  return new;
end $$;
create trigger picks_clear_called before update on public.picks for each row execute function public.picks_clear_called();

-- ── Confirm your picks ──────────────────────────────────────────────────────────────────────
create table public.pick_confirmations (
  user_id uuid not null references auth.users (id) on delete cascade,
  show_id uuid not null references public.shows (id) on delete cascade,
  confirmed_at timestamptz not null default now(),
  primary key (user_id, show_id)
);
alter table public.pick_confirmations enable row level security;
create policy confirmations_own on public.pick_confirmations for select to authenticated using (user_id = auth.uid());
revoke all on public.pick_confirmations from anon, authenticated;
grant select on public.pick_confirmations to authenticated;
grant all on public.pick_confirmations to service_role;

create or replace function public.confirm_picks(p_show uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_open int; v_mine int;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if exists (select 1 from public.shows where id = p_show and now() >= locks_at) then raise exception 'picks_locked' using errcode = 'P0001'; end if;
  select count(*) into v_open from public.questions where show_id = p_show and status = 'open';
  select count(*) into v_mine from public.picks p join public.questions q on q.id = p.question_id where p.user_id = v_uid and p.show_id = p_show and q.status = 'open';
  if v_open = 0 or v_mine < v_open then raise exception 'picks_incomplete' using errcode = '22023'; end if;
  insert into public.pick_confirmations (user_id, show_id) values (v_uid, p_show)
  on conflict (user_id, show_id) do update set confirmed_at = now();
end $$;

-- group progress now says who has confirmed
drop function public.group_pick_progress(uuid, uuid);
create function public.group_pick_progress(p_group uuid, p_show uuid)
returns table (user_id uuid, picks int, has_lock boolean, confirmed boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member(p_group) then raise exception 'not_a_member' using errcode = '42501'; end if;
  return query
    select m.user_id,
           (select count(*)::int from public.picks p where p.user_id = m.user_id and p.show_id = p_show),
           exists (select 1 from public.picks p where p.user_id = m.user_id and p.show_id = p_show and p.is_lock),
           exists (select 1 from public.pick_confirmations c where c.user_id = m.user_id and c.show_id = p_show)
    from public.memberships m
    where m.group_id = p_group and m.left_at is null;
end $$;

revoke execute on function public.call_surprise(uuid, text), public.confirm_picks(uuid), public.group_pick_progress(uuid, uuid) from public, anon;
grant execute on function public.call_surprise(uuid, text), public.confirm_picks(uuid), public.group_pick_progress(uuid, uuid) to authenticated;

-- ── DEEP CUT weekly league: your best 5 days of the week (Mon–Sun, UK) count ────────────────
create or replace function public.deepcut_week(p_group uuid default null, p_day date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_day date := coalesce(p_day, deepcut_today_date());
  v_start date := v_day - (extract(isodow from v_day)::int - 1);
  v_end date := v_start + 6;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_group is not null and not public.is_member(p_group) then raise exception 'not_a_member' using errcode = '42501'; end if;
  return (
    with days as (select generate_series(v_start, least(v_end, deepcut_today_date()), interval '1 day')::date as d),
    daily as (
      select s.user_id, d.d, sum(s.points)::int as pts
      from days d cross join lateral deepcut_scored(d.d) s
      where p_group is null or exists (select 1 from memberships m where m.group_id = p_group and m.user_id = s.user_id and m.left_at is null)
      group by s.user_id, d.d
    ),
    ranked as (select user_id, pts, row_number() over (partition by user_id order by pts desc) as rn from daily),
    totals as (
      select user_id, sum(pts) filter (where rn <= 5)::int as total, count(*)::int as days from ranked group by user_id
    ),
    ordered as (select t.*, rank() over (order by t.total desc) as pos from totals t)
    select jsonb_build_object(
      'week_start', v_start, 'week_end', v_end, 'players', (select count(*) from ordered),
      'me', (select jsonb_build_object('rank', pos, 'total', total, 'days', days) from ordered where user_id = v_uid),
      'leaders', coalesce((select jsonb_agg(jsonb_build_object('name', p.display_name, 'total', o.total, 'days', o.days, 'rank', o.pos, 'me', o.user_id = v_uid) order by o.pos, p.display_name)
                           from (select * from ordered order by pos limit 10) o join profiles p on p.id = o.user_id), '[]')
    )
  );
end $$;

-- Your DEEP CUT record, for badges: days played, streaks, answers nobody else gave, weekly wins.
create or replace function public.deepcut_my_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_days date[];
  v_best int := 0; v_run int := 0; v_prev date; v_d date;
  v_unique int; v_weeks int := 0; v_wk date; v_top uuid;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select array_agg(distinct day order by day) into v_days from deepcut_answers where user_id = v_uid;
  foreach v_d in array coalesce(v_days, '{}') loop
    v_run := case when v_prev = v_d - 1 then v_run + 1 else 1 end;
    v_best := greatest(v_best, v_run);
    v_prev := v_d;
  end loop;
  select count(*) into v_unique from deepcut_answers a
  where a.user_id = v_uid and a.correct and a.day < deepcut_today_date()
    and not exists (select 1 from deepcut_answers b where b.day = a.day and b.slot = a.slot and b.correct and b.person_id = a.person_id and b.user_id <> a.user_id);
  -- finished weeks you topped (ties count)
  for v_wk in select distinct day - (extract(isodow from day)::int - 1) from deepcut_answers where user_id = v_uid and day - (extract(isodow from day)::int - 1) + 6 < deepcut_today_date() loop
    if ((deepcut_week(null, v_wk)->'leaders'->0->>'rank')::int = 1)
       and exists (select 1 from jsonb_array_elements(deepcut_week(null, v_wk)->'leaders') l where (l->>'me')::boolean and (l->>'rank')::int = 1) then
      v_weeks := v_weeks + 1;
    end if;
  end loop;
  return jsonb_build_object('days', coalesce(array_length(v_days, 1), 0), 'best_streak', v_best, 'unique_answers', v_unique, 'weekly_wins', v_weeks);
end $$;

revoke execute on function public.deepcut_week(uuid, date), public.deepcut_my_stats() from public, anon;
grant execute on function public.deepcut_week(uuid, date), public.deepcut_my_stats() to authenticated;
