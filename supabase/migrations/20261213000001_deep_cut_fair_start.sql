-- DEEP CUT: fair for the first players of the day.
-- 1) Everyone's points are recalculated from the whole day's answers, so playing early or late
--    makes no difference to your final score: the day's scores are final at midnight (UK).
-- 2) Until enough people have answered a question, points are marked "provisional" and lean on a
--    guess of how obvious each answer is. That guess now learns from what players actually said on
--    previous days (not just how often a name appears in the record books).

create or replace function public.deepcut_scored(p_day date)
returns table (user_id uuid, slot int, person_id text, correct boolean, share numeric, points int)
language sql stable security definer set search_path = public as $$
  with a as (
    select a.user_id, a.slot, a.person_id, a.correct from deepcut_answers a where a.day = p_day
  ), n as (
    select slot, count(*)::numeric as n from a group by slot
  ), same as (
    select slot, person_id, count(*)::numeric as c from a where correct group by slot, person_id
  ), said as (
    -- how often players named each person (correctly) over the previous 90 days
    select x.person_id, count(*)::numeric as c from deepcut_answers x
    where x.correct and x.day between p_day - 90 and p_day - 1 group by x.person_id
  ), w as (
    select d.slot, p.id as person_id,
      power(p.fame + 2 * coalesce(s.c, 0), 1.5) / sum(power(p.fame + 2 * coalesce(s.c, 0), 1.5)) over (partition by d.slot) as w
    from deepcut_days d join deepcut_questions q on q.id = d.question_id
    join deepcut_people p on p.id = any (q.answers)
    left join said s on s.person_id = p.id
    where d.day = p_day
  )
  select a.user_id, a.slot, a.person_id, a.correct,
    case when a.correct then round((s.c + 10 * coalesce(w.w, 0)) / (n.n + 10), 4) end as share,
    case when a.correct then (greatest(10, round(100 * power(1 - (s.c + 10 * coalesce(w.w, 0)) / (n.n + 10), 2))) * case when a.slot = 7 then 2 else 1 end)::int else 0 end as points
  from a join n on n.slot = a.slot
  left join same s on s.slot = a.slot and s.person_id = a.person_id
  left join w on w.slot = a.slot and w.person_id = a.person_id
$$;
revoke execute on function public.deepcut_scored(date) from public, anon, authenticated;

-- How many answers a question needs before its points stop being "provisional".
create or replace function public.deepcut_settled_at() returns int language sql immutable as $$ select 20 $$;

-- Today's questions, now with "provisional" per answer.
create or replace function public.deepcut_today() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_day date := deepcut_today_date(); v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  perform deepcut_ensure_day(v_day);
  return jsonb_build_object(
    'day', v_day,
    'players', (select count(distinct user_id) from deepcut_answers where day = v_day),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'slot', d.slot, 'difficulty', q.difficulty, 'category', q.category, 'prompt', q.prompt,
        'pool', cardinality(q.answers), 'bonus', d.slot = 7,
        'mine', case when a.slot is null then null else jsonb_build_object(
          'name', coalesce(p.name, a.raw), 'correct', a.correct, 'points', s.points, 'share', s.share,
          'provisional', (select count(*) from deepcut_answers x where x.day = v_day and x.slot = d.slot) < deepcut_settled_at()) end
      ) order by d.slot)
      from deepcut_days d join deepcut_questions q on q.id = d.question_id
      left join deepcut_answers a on a.day = d.day and a.slot = d.slot and a.user_id = v_uid
      left join deepcut_people p on p.id = a.person_id
      left join deepcut_scored(v_day) s on s.user_id = v_uid and s.slot = d.slot
      where d.day = v_day), '[]')
  );
end $$;

create or replace function public.deepcut_submit(p_slot int, p_answer text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_day date := deepcut_today_date();
  v_uid uuid := auth.uid();
  v_q deepcut_questions;
  v_person deepcut_people;
  v_norm text := deepcut_norm(p_answer);
  v_correct boolean;
  v_s record;
  v_answered int;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  perform deepcut_ensure_day(v_day);
  select q.* into v_q from deepcut_days d join deepcut_questions q on q.id = d.question_id where d.day = v_day and d.slot = p_slot;
  if v_q.id is null then raise exception 'question_not_found'; end if;
  if exists (select 1 from deepcut_answers where user_id = v_uid and day = v_day and slot = p_slot) then raise exception 'already_answered'; end if;
  if v_norm <> '' then
    select * into v_person from deepcut_people where id = v_norm or v_norm = any (aliases)
    order by (id = any (v_q.answers)) desc, (id = v_norm) desc, fame desc limit 1;
  end if;
  v_correct := v_person.id is not null and v_person.id = any (v_q.answers);
  insert into deepcut_answers (user_id, day, slot, question_id, person_id, raw, correct)
  values (v_uid, v_day, p_slot, v_q.id, v_person.id, left(nullif(trim(p_answer), ''), 80), v_correct);
  select * into v_s from deepcut_scored(v_day) s where s.user_id = v_uid and s.slot = p_slot;
  select count(*) into v_answered from deepcut_answers where day = v_day and slot = p_slot;
  return jsonb_build_object(
    'correct', v_correct,
    'name', coalesce(v_person.name, nullif(trim(p_answer), '')),
    'points', v_s.points,
    'share', v_s.share,
    'answered', v_answered,
    'provisional', v_answered < deepcut_settled_at(),
    'top', deepcut_top(v_day, p_slot, 5),
    'pool', cardinality(v_q.answers),
    'example', case when v_correct then null else (
      select p.name from deepcut_people p where p.id = any (v_q.answers) order by p.fame desc, p.name limit 1) end
  );
end $$;

-- Results now say whether the day is final, so the app can show "Yesterday's final score".
create or replace function public.deepcut_results(p_day date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_day date := coalesce(p_day, deepcut_today_date());
  v_uid uuid := auth.uid();
  v_over boolean := coalesce(p_day, deepcut_today_date()) < deepcut_today_date();
  v_totals jsonb;
  v_streak int := 0;
  v_d date;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  with t as (select user_id, sum(points)::int as total from deepcut_scored(v_day) group by user_id)
  select jsonb_build_object(
    'players', count(*),
    'beaten', count(*) filter (where total < (select total from t where user_id = v_uid)),
    'rank', 1 + count(*) filter (where total > (select total from t where user_id = v_uid)),
    'total', (select total from t where user_id = v_uid),
    'leaders', (select coalesce(jsonb_agg(jsonb_build_object('name', pr.display_name, 'total', l.total, 'me', l.user_id = v_uid) order by l.total desc, pr.display_name), '[]')
                from (select * from t order by total desc limit 10) l join profiles pr on pr.id = l.user_id)
  ) into v_totals from t;
  v_d := deepcut_today_date();
  if not exists (select 1 from deepcut_answers where user_id = v_uid and day = v_d) then v_d := v_d - 1; end if;
  while exists (select 1 from deepcut_answers where user_id = v_uid and day = v_d) loop
    v_streak := v_streak + 1; v_d := v_d - 1;
  end loop;
  return v_totals || jsonb_build_object(
    'day', v_day,
    'final', v_over,
    'streak', v_streak,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'slot', d.slot, 'difficulty', q.difficulty, 'prompt', q.prompt, 'bonus', d.slot = 7, 'pool', cardinality(q.answers),
        'mine', case when a.slot is null then null else jsonb_build_object('name', coalesce(p.name, a.raw), 'correct', a.correct, 'points', s.points, 'share', s.share) end,
        'top', case when a.slot is not null or v_over then deepcut_top(v_day, d.slot, 5) end,
        'deepest', case when a.slot is not null or v_over then (
          select jsonb_build_object('name', pp.name, 'count', count(*)) from deepcut_answers x join deepcut_people pp on pp.id = x.person_id
          where x.day = v_day and x.slot = d.slot and x.correct group by pp.name, pp.fame order by count(*), pp.fame, pp.name limit 1) end,
        'source', q.source_urls[1]
      ) order by d.slot)
      from deepcut_days d join deepcut_questions q on q.id = d.question_id
      left join deepcut_answers a on a.day = d.day and a.slot = d.slot and a.user_id = v_uid
      left join deepcut_people p on p.id = a.person_id
      left join deepcut_scored(v_day) s on s.user_id = v_uid and s.slot = d.slot
      where d.day = v_day), '[]')
  );
end $$;

revoke execute on function public.deepcut_today(), public.deepcut_submit(int, text), public.deepcut_results(date) from public, anon;
grant execute on function public.deepcut_today(), public.deepcut_submit(int, text), public.deepcut_results(date) to authenticated;
