-- Player cards and friends.
--  * Your player card: ring-gear colours, an emblem, a catchphrase, the wrestler you're a fan of,
--    and up to three badges to show off. These columns only hold your CHOICES: which colours and
--    emblems you've unlocked (by level) and which badges you've earned are worked out from
--    confirmed scores whenever a card is shown, so nothing here can be faked through the API.
--  * Friends: send a request, they accept. One row per pair (smaller id first).
--  * DEEP CUT stats for anyone (aggregate numbers only), so badges on someone else's card match theirs.

-- ── Player card ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists showcase text[] not null default '{}',
  add column if not exists card_color text,
  add column if not exists card_emblem text,
  add column if not exists catchphrase text,
  add column if not exists fav_wrestler text;

alter table public.profiles drop constraint if exists profiles_card_check;
alter table public.profiles add constraint profiles_card_check check (
  cardinality(showcase) <= 3 and array_to_string(showcase, ',') ~ '^[a-z_,-]*$'
  and (card_color is null or card_color ~ '^[a-z_]{2,20}$')
  and (card_emblem is null or card_emblem ~ '^[a-z_-]{2,20}$')
  and (catchphrase is null or char_length(catchphrase) between 1 and 40)
  and (fav_wrestler is null or char_length(fav_wrestler) between 1 and 30)
);
grant update (showcase, card_color, card_emblem, catchphrase, fav_wrestler) on public.profiles to authenticated;

-- ── Friends ─────────────────────────────────────────────────────────────────────────────────
create table if not exists public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  requested_by uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),
  check (requested_by = user_a or requested_by = user_b)
);
create index if not exists friendships_b_idx on public.friendships (user_b);
alter table public.friendships enable row level security;
-- the schema's default privileges hand new tables to `authenticated`; only reading is allowed here
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;
grant all on public.friendships to service_role;
drop policy if exists friendships_own on public.friendships;
create policy friendships_own on public.friendships for select to authenticated
  using (auth.uid() in (user_a, user_b));

-- Ask to be friends. If they'd already asked you, this accepts it instead.
create or replace function public.friend_request(p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_a uuid := least(v_me, p_user);
  v_b uuid := greatest(v_me, p_user);
  f public.friendships;
begin
  if v_me is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_user is null or p_user = v_me or not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'invalid_user' using errcode = '22023';
  end if;
  select * into f from public.friendships where user_a = v_a and user_b = v_b;
  if f.user_a is not null then
    if f.status = 'accepted' then return 'friends'; end if;
    if f.requested_by = v_me then return 'requested'; end if;
    update public.friendships set status = 'accepted', accepted_at = now() where user_a = v_a and user_b = v_b;
    return 'friends';
  end if;
  -- no spamming: at most 50 requests waiting on other people
  if (select count(*) from public.friendships where requested_by = v_me and status = 'pending') >= 50 then
    raise exception 'too_many_requests' using errcode = 'P0001';
  end if;
  insert into public.friendships (user_a, user_b, requested_by) values (v_a, v_b, v_me);
  return 'requested';
end $$;

-- Accept or decline a request someone sent you.
create or replace function public.friend_respond(p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
    where user_a = least(v_me, p_user) and user_b = greatest(v_me, p_user) and status = 'pending' and requested_by = p_user;
  else
    delete from public.friendships
    where user_a = least(v_me, p_user) and user_b = greatest(v_me, p_user) and status = 'pending' and requested_by = p_user;
  end if;
end $$;

-- Unfriend, or cancel a request you sent.
create or replace function public.friend_remove(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  delete from public.friendships where user_a = least(auth.uid(), p_user) and user_b = greatest(auth.uid(), p_user);
end $$;

-- ── DEEP CUT stats for any player (the same numbers deepcut_my_stats gives you) ─────────────
create or replace function public.deepcut_player_stats(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days date[];
  v_best int := 0; v_run int := 0; v_prev date; v_d date;
  v_unique int; v_weeks int := 0; v_wk date;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select array_agg(distinct day order by day) into v_days from deepcut_answers where user_id = p_user;
  foreach v_d in array coalesce(v_days, '{}') loop
    v_run := case when v_prev = v_d - 1 then v_run + 1 else 1 end;
    v_best := greatest(v_best, v_run);
    v_prev := v_d;
  end loop;
  select count(*) into v_unique from deepcut_answers a
  where a.user_id = p_user and a.correct and a.day < deepcut_today_date()
    and not exists (select 1 from deepcut_answers b where b.day = a.day and b.slot = a.slot and b.correct and b.person_id = a.person_id and b.user_id <> a.user_id);
  -- finished weeks they topped (ties count): best 5 days of the week, as in deepcut_week
  for v_wk in select distinct day - (extract(isodow from day)::int - 1) from deepcut_answers
              where user_id = p_user and day - (extract(isodow from day)::int - 1) + 6 < deepcut_today_date() loop
    if exists (
      with days as (select generate_series(v_wk, v_wk + 6, interval '1 day')::date as d),
      daily as (select s.user_id, d.d, sum(s.points)::int as pts from days d cross join lateral deepcut_scored(d.d) s group by s.user_id, d.d),
      ranked as (select user_id, pts, row_number() over (partition by user_id order by pts desc) as rn from daily),
      totals as (select user_id, coalesce(sum(pts) filter (where rn <= 5), 0)::int as total from ranked group by user_id)
      select 1 from totals t where t.user_id = p_user and t.total = (select max(total) from totals)
    ) then
      v_weeks := v_weeks + 1;
    end if;
  end loop;
  return jsonb_build_object('days', coalesce(array_length(v_days, 1), 0), 'best_streak', v_best, 'unique_answers', v_unique, 'weekly_wins', v_weeks);
end $$;

revoke execute on function public.friend_request(uuid), public.friend_respond(uuid, boolean), public.friend_remove(uuid), public.deepcut_player_stats(uuid) from public, anon;
grant execute on function public.friend_request(uuid), public.friend_respond(uuid, boolean), public.friend_remove(uuid), public.deepcut_player_stats(uuid) to authenticated;
