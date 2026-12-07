-- BLITZ: head to head with a friend. One "name as many as you can" question, 60 seconds, one
-- point for every right answer (rarity doesn't count here). Start one, play your turn, send the
-- link; your friend plays the same question whenever they like (or at the same time) and you
-- both see the result. Everything is checked and timed on the server; the answers only come
-- out once you've played.
set search_path = public, extensions, public;

create table public.blitz_games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  question_id uuid not null references public.deepcut_questions (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  rematch_of uuid references public.blitz_games (id) on delete set null
);
create table public.blitz_players (
  game_id uuid not null references public.blitz_games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  primary key (game_id, user_id)
);
create table public.blitz_guesses (
  game_id uuid not null,
  user_id uuid not null,
  answer_id text,                 -- the answer it matched (null: not a right answer)
  raw text not null,
  correct boolean not null,
  at timestamptz not null default now(),
  foreign key (game_id, user_id) references public.blitz_players (game_id, user_id) on delete cascade
);
create unique index blitz_guesses_once on public.blitz_guesses (game_id, user_id, answer_id) where correct;
create index blitz_players_user on public.blitz_players (user_id);

alter table public.blitz_games enable row level security;
alter table public.blitz_players enable row level security;
alter table public.blitz_guesses enable row level security;
revoke all on public.blitz_games, public.blitz_players, public.blitz_guesses from anon, authenticated;
grant all on public.blitz_games, public.blitz_players, public.blitz_guesses to service_role;

-- 60 seconds, plus a moment for the last answer to arrive
create function public.blitz_seconds() returns int language sql immutable as $$ select 60 $$;

-- a player's turn is over: they said so, or the clock ran out
create function public.blitz_done(p public.blitz_players) returns boolean language sql stable as $$
  select p.finished_at is not null or (p.started_at is not null and now() > p.started_at + make_interval(secs => public.blitz_seconds() + 3))
$$;

create function public.blitz_score(p_game uuid, p_user uuid) returns int language sql stable as $$
  select count(*)::int from public.blitz_guesses where game_id = p_game and user_id = p_user and correct
$$;

-- Start a Blitz (or a rematch on a new question): you're in it, and it has a code to send.
create function public.blitz_create(p_rematch uuid default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, public as $$
declare v_uid uuid := auth.uid(); v_q uuid; v_g public.blitz_games;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_rematch is not null and not exists (select 1 from blitz_players where game_id = p_rematch and user_id = v_uid) then raise exception 'not_your_game'; end if;
  -- a question with plenty of answers, preferring ones you haven't had in a Blitz
  select q.id into v_q from deepcut_questions q
  where q.active and cardinality(q.answers) >= 12
  order by exists (select 1 from blitz_games g join blitz_players p on p.game_id = g.id where g.question_id = q.id and p.user_id = v_uid), random()
  limit 1;
  if v_q is null then raise exception 'no_question'; end if;
  insert into blitz_games (question_id, created_by, rematch_of) values (v_q, v_uid, p_rematch) returning * into v_g;
  insert into blitz_players (game_id, user_id) values (v_g.id, v_uid);
  return jsonb_build_object('id', v_g.id, 'code', v_g.code);
end $$;

-- Everything the screen needs. The question shows once you've started (or finished); the answers
-- and the other player's guesses once your turn is over.
create function public.blitz_view(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions, public as $$
declare v_uid uuid := auth.uid(); v_g public.blitz_games; v_q public.deepcut_questions; v_me public.blitz_players; v_done boolean; v_all_done boolean; v_players jsonb;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_g from blitz_games where code = upper(trim(p_code));
  if v_g.id is null then raise exception 'blitz_not_found'; end if;
  select * into v_q from deepcut_questions where id = v_g.question_id;
  select * into v_me from blitz_players where game_id = v_g.id and user_id = v_uid;
  v_done := v_me.user_id is not null and blitz_done(v_me);
  select bool_and(blitz_done(p)) and count(*) = 2 into v_all_done from blitz_players p where p.game_id = v_g.id;
  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', p.user_id, 'name', pr.display_name, 'me', p.user_id = v_uid,
      'state', case when blitz_done(p) then 'done' when p.started_at is not null then 'playing' else 'waiting' end,
      -- their score is the one to beat; their answers only once you've played
      'score', case when blitz_done(p) then blitz_score(v_g.id, p.user_id) end,
      'guesses', case when p.user_id = v_uid or (v_done and blitz_done(p)) then (
        select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(e.name, x.raw), 'correct', x.correct) order by x.at), '[]')
        from blitz_guesses x left join deepcut_people e on e.id = x.answer_id where x.game_id = v_g.id and x.user_id = p.user_id) end
    ) order by p.joined_at), '[]')
  into v_players from blitz_players p join profiles pr on pr.id = p.user_id where p.game_id = v_g.id;
  return jsonb_build_object(
    'id', v_g.id, 'code', v_g.code, 'created_at', v_g.created_at, 'players', v_players,
    'seconds', blitz_seconds(), 'pool', cardinality(v_q.answers),
    'can_join', v_me.user_id is null and (select count(*) from blitz_players where game_id = v_g.id) < 2,
    'prompt', case when v_me.started_at is not null or v_all_done then v_q.prompt end,
    'started_at', v_me.started_at, 'server_now', now(), 'mode', 'name_many',
    'finished', v_done,
    -- the answers nobody got, once your turn is over
    'missed', case when v_done then (
      select coalesce(jsonb_agg(e.name order by e.fame desc, e.name), '[]') from (
        select e.* from deepcut_people e where e.id = any (v_q.answers)
          and not exists (select 1 from blitz_guesses x where x.game_id = v_g.id and x.answer_id = e.id and x.correct)
        order by e.fame desc, e.name limit 12) e) end
  );
end $$;

-- Your go: joins you if there's room, starts your clock (once) and gives you the question.
create function public.blitz_start(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions, public as $$
declare v_uid uuid := auth.uid(); v_g public.blitz_games;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_g from blitz_games where code = upper(trim(p_code)) for update;
  if v_g.id is null then raise exception 'blitz_not_found'; end if;
  if not exists (select 1 from blitz_players where game_id = v_g.id and user_id = v_uid) then
    if (select count(*) from blitz_players where game_id = v_g.id) >= 2 then raise exception 'blitz_full'; end if;
    insert into blitz_players (game_id, user_id) values (v_g.id, v_uid);
  end if;
  update blitz_players set started_at = now() where game_id = v_g.id and user_id = v_uid and started_at is null;
  return blitz_view(p_code);
end $$;

-- One typed answer: right (and new) scores a point.
create function public.blitz_guess(p_code text, p_answer text) returns jsonb
language plpgsql security definer set search_path = public, extensions, public as $$
declare v_uid uuid := auth.uid(); v_g public.blitz_games; v_q public.deepcut_questions; v_me public.blitz_players; v_norm text := deepcut_norm(p_answer); v_e public.deepcut_people;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_g from blitz_games where code = upper(trim(p_code));
  select * into v_me from blitz_players where game_id = v_g.id and user_id = v_uid;
  if v_me.started_at is null then raise exception 'blitz_not_started'; end if;
  if blitz_done(v_me) then raise exception 'blitz_time_up'; end if;
  if v_norm = '' then return jsonb_build_object('correct', false, 'empty', true); end if;
  select * into v_q from deepcut_questions where id = v_g.question_id;
  -- the question's own answers first, then anyone else with that name
  select * into v_e from deepcut_people e
  where  (deepcut_norm(e.name) = v_norm or v_norm = any (e.aliases) or e.id = v_norm)
  order by (e.id = any (v_q.answers)) desc, e.fame desc limit 1;
  if v_e.id is not null and v_e.id = any (v_q.answers) then
    if exists (select 1 from blitz_guesses where game_id = v_g.id and user_id = v_uid and answer_id = v_e.id and correct) then
      return jsonb_build_object('correct', false, 'repeat', true, 'name', v_e.name);
    end if;
    insert into blitz_guesses (game_id, user_id, answer_id, raw, correct) values (v_g.id, v_uid, v_e.id, left(trim(p_answer), 80), true);
    return jsonb_build_object('correct', true, 'name', v_e.name, 'score', blitz_score(v_g.id, v_uid));
  end if;
  if (select count(*) from blitz_guesses where game_id = v_g.id and user_id = v_uid) < 300 then
    insert into blitz_guesses (game_id, user_id, answer_id, raw, correct) values (v_g.id, v_uid, null, left(trim(p_answer), 80), false);
  end if;
  return jsonb_build_object('correct', false, 'name', coalesce(v_e.name, left(trim(p_answer), 80)));
end $$;

-- Done (or out of time).
create function public.blitz_finish(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions, public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  update blitz_players p set finished_at = least(now(), p.started_at + make_interval(secs => blitz_seconds()))
  from blitz_games g where g.id = p.game_id and g.code = upper(trim(p_code)) and p.user_id = v_uid and p.started_at is not null and p.finished_at is null;
  return blitz_view(p_code);
end $$;

-- Your Blitzes, newest first: whose turn it is and how it ended.
create function public.blitz_mine() returns jsonb
language sql stable security definer set search_path = public, extensions, public as $$
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]') from (
    select jsonb_build_object(
      'code', g.code, 'created_at', g.created_at,
      'my_state', case when blitz_done(me) then 'done' when me.started_at is not null then 'playing' else 'waiting' end,
      'my_score', case when blitz_done(me) then blitz_score(g.id, me.user_id) end,
      'them', (select jsonb_build_object('name', pr.display_name, 'state', case when blitz_done(o) then 'done' when o.started_at is not null then 'playing' else 'waiting' end,
                 'score', case when blitz_done(o) and blitz_done(me) then blitz_score(g.id, o.user_id) end)
               from blitz_players o join profiles pr on pr.id = o.user_id where o.game_id = g.id and o.user_id <> me.user_id)
    ) as x
    from blitz_players me join blitz_games g on g.id = me.game_id
    where me.user_id = auth.uid() and g.created_at > now() - interval '30 days'
    order by g.created_at desc limit 20
  ) t
$$;

revoke execute on function public.blitz_done(public.blitz_players), public.blitz_score(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.blitz_create(uuid), public.blitz_view(text), public.blitz_start(text), public.blitz_guess(text, text), public.blitz_finish(text), public.blitz_mine() from public, anon;
grant execute on function public.blitz_create(uuid), public.blitz_view(text), public.blitz_start(text), public.blitz_guess(text, text), public.blitz_finish(text), public.blitz_mine() to authenticated;
