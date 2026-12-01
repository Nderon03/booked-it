-- Live results while a show is on. Players see, per match question, what the results pages say
-- so far: "confirmed" once two independent sources agree (or an admin confirmed it), "early"
-- with one source. Show-wide questions (cash-ins, title-change counts, any DQ) wait for the end,
-- because "no cash-in yet" isn't an answer until the show is over. Scoring is unchanged: points
-- are only given after the show, by the settle step.
create or replace function public.live_results(p_show uuid)
returns table (question_id uuid, option_ids jsonb, sources int, confirmed boolean)
language sql stable security definer set search_path = public as $$
  with s as (
    select id from shows where id = p_show and status = 'published' and now() >= locks_at
  ), qs as (
    select q.id from questions q join s on s.id = q.show_id where q.match_key is not null and q.status = 'open'
  ), latest as (
    select distinct on (r.question_id, r.source) r.question_id, r.source, r.answer, r.is_admin
    from result_reports r join qs on qs.id = r.question_id
    order by r.question_id, r.source, r.created_at desc
  ), answers as (
    select question_id, answer, count(*)::int as n, bool_or(is_admin) as admin
    from latest where answer is not null and jsonb_typeof(answer) = 'array'
    group by question_id, answer
  )
  select distinct on (question_id) question_id, answer, n, (n >= 2 or admin)
  from answers
  order by question_id, admin desc, n desc
$$;
revoke execute on function public.live_results(uuid) from public, anon;
grant execute on function public.live_results(uuid) to authenticated;
