-- Live results: once the show has ended, show-wide questions (cash-ins) appear too, as soon as
-- the results pages report them. (Derived ones — title-change count, any DQ — are worked out in
-- the app from the match answers they depend on.)
create or replace function public.live_results(p_show uuid)
returns table (question_id uuid, option_ids jsonb, sources int, confirmed boolean)
language sql stable security definer set search_path = public as $$
  with s as (
    select id, ends_at from shows where id = p_show and status = 'published' and now() >= locks_at
  ), qs as (
    select q.id from questions q join s on s.id = q.show_id
    where q.status = 'open' and (q.match_key is not null or now() >= s.ends_at)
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

-- Autopilot runs remember who started them ('schedule' = the automatic 15-minute job, else 'manual'),
-- so Admin → Health can say whether the schedule is actually running.
alter table public.autopilot_runs add column if not exists trigger text not null default 'manual';
