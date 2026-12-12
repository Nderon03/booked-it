-- Late picks: once a live show starts, a match with no result yet stays open to pick (only if you
-- hadn't picked it before the bell, never the Lock, never long or Kickoff matches, never pre-taped
-- shows or cards closed early for spoilers). A late pick counts only if it was made at least 25 minutes before the match's first
-- result: the scoring applies that (game/late.ts). Adds two functions and replaces submit_pick.

create or replace function public.late_pick_open(p_question uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from questions q
    join shows s on s.id = q.show_id
    join matches m on m.show_id = q.show_id and m.key = q.match_key
    where q.id = p_question
      and s.status = 'published' and s.kind in ('raw', 'smackdown', 'ple')
      and s.taping_starts_at is null
      -- closed early: only the Kickoff close (a card with a Kickoff match, exactly an hour before the bell) keeps late picks
      and (s.locked_early_at is null or (
        abs(extract(epoch from (s.locked_early_at - (s.starts_at - interval '60 minutes')))) <= 60
        and exists (select 1 from matches k where k.show_id = s.id and k.is_kickoff)))
      and not m.is_kickoff
      and now() >= s.locks_at and now() < s.ends_at
      and q.status = 'open' and q.derived is null and q.mirror_of is null and not q.admin_confirm_only
      and m.stipulation not in ('rumble', 'elimination_chamber', 'survivor_series', 'wargames', 'battle_royal', 'gauntlet')
      and not exists (
        select 1 from result_reports r join questions q2 on q2.id = r.question_id
        where q2.show_id = q.show_id and q2.match_key = q.match_key
          and r.answer is not null and jsonb_typeof(r.answer) = 'array'
      )
  )
$$;

-- the questions on this card you can still pick now the show has started
create or replace function public.late_open(p_show uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select q.id from questions q
  where q.show_id = p_show and public.late_pick_open(q.id)
    and not exists (select 1 from picks p where p.question_id = q.id and p.user_id = auth.uid())
$$;

create or replace function public.submit_pick(p_question uuid, p_option uuid, p_lock boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  q record;
  v_late boolean := false;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select qu.id, qu.show_id, qu.lockable, qu.status, s.locks_at, s.status as show_status, s.opens_at
    into q from public.questions qu join public.shows s on s.id = qu.show_id where qu.id = p_question;
  if q.id is null or q.show_status = 'draft' then raise exception 'question_not_found' using errcode = 'P0002'; end if;
  if now() >= q.locks_at then
    -- after the bell: only a first pick on a match that's still to come, and never the Lock
    v_late := public.late_pick_open(p_question)
      and not exists (select 1 from public.picks where user_id = v_uid and question_id = p_question)
      and not p_lock;
    if not v_late then
      raise exception 'picks_locked' using errcode = 'P0001', hint = 'Picks for this match are closed.';
    end if;
  elsif q.status <> 'open' or q.show_status <> 'published' then
    raise exception 'picks_locked' using errcode = 'P0001', hint = 'Picks for this show are closed.';
  end if;
  if q.opens_at is not null and now() < q.opens_at then raise exception 'picks_not_open' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.options where id = p_option and question_id = p_question) then
    raise exception 'invalid_option' using errcode = '22023';
  end if;
  if p_lock and not q.lockable then raise exception 'not_lockable' using errcode = '22023'; end if;

  if p_lock then
    update public.picks set is_lock = false where user_id = v_uid and show_id = q.show_id and is_lock and question_id <> p_question;
  end if;

  insert into public.picks as pk (user_id, question_id, option_id, show_id, is_lock, picked_at)
  values (v_uid, p_question, p_option, q.show_id, p_lock, now())
  on conflict (user_id, question_id) do update
    set option_id = excluded.option_id,
        is_lock = excluded.is_lock,
        -- changing your answer resets the futures early-call clock; moving the Lock doesn't
        picked_at = case when pk.option_id <> excluded.option_id then now() else pk.picked_at end;
end $$;

revoke execute on function public.late_pick_open(uuid), public.late_open(uuid) from public, anon;
grant execute on function public.late_open(uuid) to authenticated;
grant execute on function public.late_pick_open(uuid) to authenticated;
