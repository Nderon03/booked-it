-- Sports Brain: one rating across Booked It (wrestling), Grand Pix (F1) and League of My Own
-- (football). The three apps share sign-in, so one person is one row.
--   In each app: your hit rate on settled calls in the last 120 days (at least 10 calls), turned
--   into a percentile among that app's players (100 = the best). Your Sports Brain is the three
--   added up (up to 300), so the championship goes to whoever reads all three sports best.
-- plpgsql, and each other app's tables are only read when they exist, so this works whichever
-- apps are installed in the project.

create or replace function public.sports_brain(p_limit int default 50)
returns table (rank int, user_id uuid, display_name text, brain int, apps int, wrestling int, f1 int, football int)
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_since timestamptz := now() - interval '120 days';
  v_min int := 10;
  w jsonb := '{}';
  f jsonb := '{}';
  fb jsonb := '{}';
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;

  select coalesce(jsonb_object_agg(u, pct), '{}') into w from (
    select u, round(100 * cume_dist() over (order by rate))::int pct from (
      select p.user_id u, avg((p.option_id = any (q.correct_option_ids))::int) rate
      from public.picks p join public.questions q on q.id = p.question_id join public.shows s on s.id = q.show_id
      where q.status = 'settled' and s.starts_at >= v_since
      group by p.user_id having count(*) >= v_min
    ) a
  ) b;

  if to_regclass('grandpix.picks') is not null then
    select coalesce(jsonb_object_agg(u, pct), '{}') into f from (
      select u, round(100 * cume_dist() over (order by rate))::int pct from (
        select p.user_id u, avg((p.option_id = any (q.correct_option_ids))::int) rate
        from grandpix.picks p join grandpix.questions q on q.id = p.question_id join grandpix.sessions s on s.id = q.session_id
        where q.status = 'settled' and s.scheduled_start >= v_since and not (p.option_id = any (q.void_option_ids))
        group by p.user_id having count(*) >= v_min
      ) a
    ) b;
  end if;

  if to_regclass('lomo.predictions') is not null then
    select coalesce(jsonb_object_agg(u, pct), '{}') into fb from (
      select u, round(100 * cume_dist() over (order by rate))::int pct from (
        select pr.user_id u, avg((lomo.match_points(pr.home, pr.away, m.home_goals, m.away_goals) > 0)::int) rate
        from lomo.predictions pr join lomo.matches m on m.id = pr.match_id
        where lomo.match_final(m) and m.kickoff >= v_since
        group by pr.user_id having count(*) >= v_min
      ) a
    ) b;
  end if;

  return query
    with ids as (
      select key::uuid u from jsonb_each(w) union select key::uuid from jsonb_each(f) union select key::uuid from jsonb_each(fb)
    ),
    t as (
      select ids.u, (w ->> ids.u::text)::int sw, (f ->> ids.u::text)::int sf, (fb ->> ids.u::text)::int sfb from ids
    ),
    r as (
      select t.*, coalesce(sw, 0) + coalesce(sf, 0) + coalesce(sfb, 0) total,
        (sw is not null)::int + (sf is not null)::int + (sfb is not null)::int n
      from t
    ),
    ranked as (select r.*, rank() over (order by total desc, n desc) rk from r)
    select rk::int, ranked.u, coalesce(pr.display_name, 'Player'), total, n, sw, sf, sfb
    from ranked left join public.profiles pr on pr.id = ranked.u
    where rk <= greatest(1, least(coalesce(p_limit, 50), 200)) or ranked.u = auth.uid()
    order by rk, pr.display_name;
end $$;

revoke execute on function public.sports_brain(int) from public, anon;
grant execute on function public.sports_brain(int) to authenticated, service_role;
