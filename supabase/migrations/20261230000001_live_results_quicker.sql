-- Live results during a show say "Confirmed" sooner: two sites agreeing, WWE.com on its own, or a
-- single site's answer that has stood for 30 minutes with no site saying anything different
-- (the same rule the results use). Replaces the function only; nothing else changes.
create or replace function public.live_results(p_show uuid)
returns table (question_id uuid, option_ids jsonb, sources int, confirmed boolean)
language sql stable security definer set search_path = public as $$
  with s as (
    select id, ends_at from shows where id = p_show and status = 'published' and now() >= locks_at
  ), qs as (
    select q.id from questions q join s on s.id = q.show_id
    where q.status = 'open' and (q.match_key is not null or now() >= s.ends_at)
  ), latest as (
    select distinct on (r.question_id, r.source) r.question_id, r.source, r.answer, r.is_admin, r.created_at
    from result_reports r join qs on qs.id = r.question_id
    order by r.question_id, r.source, r.created_at desc
  ), clear as (
    select * from latest where answer is not null and jsonb_typeof(answer) = 'array'
  ), answers as (
    select question_id, answer, count(*)::int as n, bool_or(is_admin) as admin,
           bool_or(source in ('source:wwe.com', 'source:www.wwe.com')) as official, max(created_at) as at
    from clear group by question_id, answer
  ), kinds as (
    select question_id, count(*)::int as k from answers group by question_id
  )
  select distinct on (a.question_id) a.question_id, a.answer, a.n,
         (a.admin or a.n >= 2 or (k.k = 1 and (a.official or a.at <= now() - interval '30 minutes')))
  from answers a join kinds k using (question_id)
  order by a.question_id, a.admin desc, a.n desc
$$;
revoke execute on function public.live_results(uuid) from public, anon;
grant execute on function public.live_results(uuid) to authenticated;
