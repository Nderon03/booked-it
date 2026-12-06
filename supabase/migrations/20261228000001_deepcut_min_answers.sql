-- DEEP CUT: a question needs at least 8 accepted answers to be asked (fewer and everyone knows
-- them all, so nobody scores). The bank builder already drops shorter questions; this makes sure
-- the daily picker never uses one, whatever is in the table.
create or replace function public.deepcut_ensure_day(p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_plan text[] := array['easy', 'easy', 'medium', 'medium', 'hard', 'hard', 'hard'];
  v_used_cats text[] := '{}';
  v_used_q uuid[] := '{}';
  v_q record;
  i int;
begin
  if exists (select 1 from deepcut_days where day = p_day) then return; end if;
  perform pg_advisory_xact_lock(hashtext('deepcut:' || p_day));
  if exists (select 1 from deepcut_days where day = p_day) then return; end if;
  for i in 1 .. 7 loop
    select q.id, q.category into v_q
    from deepcut_questions q
    where q.active and q.difficulty = v_plan[i] and not (q.id = any (v_used_q))
      and cardinality(q.answers) >= 8
    order by (q.category = any (v_used_cats)), q.last_used nulls first, random()
    limit 1;
    if v_q.id is null then continue; end if;
    insert into deepcut_days (day, slot, question_id) values (p_day, i, v_q.id);
    update deepcut_questions set last_used = p_day where id = v_q.id;
    v_used_q := v_used_q || v_q.id;
    v_used_cats := v_used_cats || v_q.category;
  end loop;
end $$;
revoke execute on function public.deepcut_ensure_day(date) from public, anon, authenticated;
