-- DEEP CUT: after you've answered a question (or the day is over) you can open every accepted
-- answer, ordered from most-said to the ones nobody thought of.
create or replace function public.deepcut_all_answers(p_day date, p_slot int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_q uuid;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select question_id into v_q from deepcut_days where day = p_day and slot = p_slot;
  if v_q is null then raise exception 'question_not_found'; end if;
  if p_day >= deepcut_today_date() and not exists (select 1 from deepcut_answers where user_id = v_uid and day = p_day and slot = p_slot) then
    raise exception 'answer_first';
  end if;
  return (
    with n as (select count(*)::numeric as n from deepcut_answers where day = p_day and slot = p_slot)
    select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'count', t.c, 'share', case when n.n > 0 then round(t.c / n.n, 4) else 0 end) order by t.c desc, t.name), '[]')
    from (
      select p.name, (select count(*) from deepcut_answers a where a.day = p_day and a.slot = p_slot and a.correct and a.person_id = p.id) as c
      from deepcut_questions q join deepcut_people p on p.id = any (q.answers) where q.id = v_q
    ) t, n
  );
end $$;
revoke execute on function public.deepcut_all_answers(date, int) from public, anon;
grant execute on function public.deepcut_all_answers(date, int) to authenticated;
