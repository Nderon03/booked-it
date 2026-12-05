-- Sports Brain weekly league: this week (Monday to Sunday, UK time) across all three apps.
--   Each sport: your hit rate on this week's settled calls (at least 3 of them), 0 to 100. Your
--   week is the three added up (up to 300), so it rewards reading every sport, every week.
--   p_week 0 = this week, 1 = last week (for "last week's winner").
--   p_friends: only you and your friends (accepted in any of the three apps).
-- Each other app's tables are only read when they exist, so this works whichever apps are installed.

create or replace function public.sports_brain_week(p_week int default 0, p_friends boolean default true, p_limit int default 20)
returns table (rank int, user_id uuid, display_name text, score int, apps int, wrestling int, f1 int, football int, calls int, week_start date)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_me uuid := auth.uid();
  v_from timestamptz := (date_trunc('week', now() at time zone 'Europe/London') - make_interval(days => 7 * greatest(0, least(coalesce(p_week, 0), 52)))) at time zone 'Europe/London';
  v_to timestamptz := v_from + interval '7 days';
  v_min int := 3;
  w jsonb := '{}';
  f jsonb := '{}';
  fb jsonb := '{}';
  pals uuid[] := '{}';
begin
  if v_me is null then raise exception 'not_signed_in' using errcode = '28000'; end if;

  -- friends in any of the three apps
  select coalesce(array_agg(distinct x), '{}') into pals from (
    select case when user_a = v_me then user_b else user_a end x from public.friendships where status = 'accepted' and v_me in (user_a, user_b)
  ) a;
  if to_regclass('grandpix.friendships') is not null then
    execute 'select coalesce(array_agg(distinct x), ''{}'') from (select unnest($1) x union select case when user_a = $2 then user_b else user_a end from grandpix.friendships where status = ''accepted'' and $2 in (user_a, user_b)) a'
      into pals using pals, v_me;
  end if;
  if to_regclass('lomo.friendships') is not null then
    execute 'select coalesce(array_agg(distinct x), ''{}'') from (select unnest($1) x union select case when user_a = $2 then user_b else user_a end from lomo.friendships where status = ''accepted'' and $2 in (user_a, user_b)) a'
      into pals using pals, v_me;
  end if;

  -- wrestling: Booked It picks on this week's settled shows
  select coalesce(jsonb_object_agg(u, jsonb_build_array(pct, n)), '{}') into w from (
    select p.user_id u, round(100 * avg((p.option_id = any (q.correct_option_ids))::int))::int pct, count(*)::int n
    from public.picks p join public.questions q on q.id = p.question_id join public.shows s on s.id = q.show_id
    where q.status = 'settled' and s.starts_at >= v_from and s.starts_at < v_to
    group by p.user_id having count(*) >= v_min
  ) a;

  if to_regclass('grandpix.picks') is not null then
    execute 'select coalesce(jsonb_object_agg(u, jsonb_build_array(pct, n)), ''{}'') from (
      select p.user_id u, round(100 * avg((p.option_id = any (q.correct_option_ids))::int))::int pct, count(*)::int n
      from grandpix.picks p join grandpix.questions q on q.id = p.question_id join grandpix.sessions s on s.id = q.session_id
      where q.status = ''settled'' and s.scheduled_start >= $1 and s.scheduled_start < $2 and not (p.option_id = any (q.void_option_ids))
      group by p.user_id having count(*) >= $3) a'
      into f using v_from, v_to, v_min;
  end if;

  if to_regclass('lomo.predictions') is not null then
    execute 'select coalesce(jsonb_object_agg(u, jsonb_build_array(pct, n)), ''{}'') from (
      select pr.user_id u, round(100 * avg((lomo.match_points(pr.home, pr.away, m.home_goals, m.away_goals) > 0)::int))::int pct, count(*)::int n
      from lomo.predictions pr join lomo.matches m on m.id = pr.match_id
      where lomo.match_final(m) and m.kickoff >= $1 and m.kickoff < $2
      group by pr.user_id having count(*) >= $3) a'
      into fb using v_from, v_to, v_min;
  end if;

  return query
    with ids as (
      select key::uuid u from jsonb_each(w) union select key::uuid from jsonb_each(f) union select key::uuid from jsonb_each(fb)
    ),
    t as (
      select ids.u, (w -> ids.u::text ->> 0)::int sw, (f -> ids.u::text ->> 0)::int sf, (fb -> ids.u::text ->> 0)::int sfb,
        coalesce((w -> ids.u::text ->> 1)::int, 0) + coalesce((f -> ids.u::text ->> 1)::int, 0) + coalesce((fb -> ids.u::text ->> 1)::int, 0) nc
      from ids
      where not coalesce(p_friends, true) or ids.u = v_me or ids.u = any (pals)
    ),
    r as (
      select t.*, coalesce(sw, 0) + coalesce(sf, 0) + coalesce(sfb, 0) total,
        (sw is not null)::int + (sf is not null)::int + (sfb is not null)::int n
      from t
    ),
    ranked as (select r.*, rank() over (order by total desc, n desc) rk from r)
    select rk::int, ranked.u, coalesce(pr.display_name, 'Player'), total, n, sw, sf, sfb, nc, (v_from at time zone 'Europe/London')::date
    from ranked left join public.profiles pr on pr.id = ranked.u
    where rk <= greatest(1, least(coalesce(p_limit, 20), 200)) or ranked.u = v_me
    order by rk, pr.display_name;
end $$;

revoke execute on function public.sports_brain_week(int, boolean, int) from public, anon;
grant execute on function public.sports_brain_week(int, boolean, int) to authenticated, service_role;
