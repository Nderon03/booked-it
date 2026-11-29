-- DEEP CUT: the daily WWE trivia game. Seven "name one…" questions a day (2 easy, 2 medium,
-- 2 hard, and the Deep Cut — a hard one worth double). Any correct answer scores; the fewer
-- players who gave the same answer, the more it's worth. Answers never leave the server
-- until you've answered.
-- The question bank itself is in supabase/deepcut_bank.sql (generated from Wikipedia).

create table public.deepcut_people (
  id text primary key,            -- normalised name, e.g. 'hulk hogan'
  name text not null,             -- shown name
  aliases text[] not null default '{}', -- normalised names it can be typed as
  fame int not null default 1     -- how often they appear in the source tables (obvious answers score less early on)
);
create index deepcut_people_aliases on public.deepcut_people using gin (aliases);

create table public.deepcut_questions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  category text not null,
  prompt text not null,
  answers text[] not null,        -- deepcut_people ids
  source_urls text[] not null default '{}',
  active boolean not null default true,
  last_used date
);

create table public.deepcut_days (
  day date not null,
  slot int not null check (slot between 1 and 7),
  question_id uuid not null references public.deepcut_questions (id),
  primary key (day, slot)
);

create table public.deepcut_answers (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  slot int not null,
  question_id uuid not null references public.deepcut_questions (id),
  person_id text references public.deepcut_people (id),
  raw text,
  correct boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day, slot),
  foreign key (day, slot) references public.deepcut_days (day, slot)
);
create index deepcut_answers_day on public.deepcut_answers (day, slot);

alter table public.deepcut_people enable row level security;
alter table public.deepcut_questions enable row level security;
alter table public.deepcut_days enable row level security;
alter table public.deepcut_answers enable row level security;

-- the names list (for type-ahead) is public to players; everything else only through the functions below
create policy "players read names" on public.deepcut_people for select to authenticated using (true);
create policy "own answers" on public.deepcut_answers for select to authenticated using (user_id = auth.uid());
revoke all on public.deepcut_people, public.deepcut_questions, public.deepcut_days, public.deepcut_answers from anon, authenticated;
grant select on public.deepcut_people to authenticated;
grant select on public.deepcut_answers to authenticated;
grant all on public.deepcut_people, public.deepcut_questions, public.deepcut_days, public.deepcut_answers to service_role;

-- The game day runs midnight to midnight UK time.
create or replace function public.deepcut_today_date() returns date
language sql stable as $$ select (now() at time zone 'Europe/London')::date $$;

-- Same rules as norm() in scripts/deepcut/build.mjs.
create or replace function public.deepcut_norm(t text) returns text
language sql immutable as $$
  select trim(regexp_replace(regexp_replace(regexp_replace(
    translate(lower(coalesce(t, '')), 'áàâäãåéèêëíìîïóòôöõúùûüñçýÿ', 'aaaaaaeeeeiiiiooooouuuuncyy'),
    '&', ' and ', 'g'), '[^a-z0-9]+', ' ', 'g'), '^ ?the ', ''))
$$;

-- Pick the day's seven: least recently used first, one per category where possible.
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
    order by (q.category = any (v_used_cats)), q.last_used nulls first, random()
    limit 1;
    if v_q.id is null then continue; end if;
    insert into deepcut_days (day, slot, question_id) values (p_day, i, v_q.id);
    update deepcut_questions set last_used = p_day where id = v_q.id;
    v_used_q := v_used_q || v_q.id;
    v_used_cats := v_used_cats || v_q.category;
  end loop;
end $$;

-- Live scores for a day. Rarity = the share of players who gave that answer, nudged by how
-- famous the answer is while few people have played (so the first Hulk Hogan isn't worth 100).
--   share  = (same answers + 10 × fame weight) / (everyone who answered + 10)
--   points = 100 × (1 − share)², at least 10 for any correct answer; the Deep Cut (slot 7) is doubled.
create or replace function public.deepcut_scored(p_day date)
returns table (user_id uuid, slot int, person_id text, correct boolean, share numeric, points int)
language sql stable security definer set search_path = public as $$
  with a as (
    select a.user_id, a.slot, a.person_id, a.correct, a.question_id from deepcut_answers a where a.day = p_day
  ), n as (
    select slot, count(*)::numeric as n from a group by slot
  ), same as (
    select slot, person_id, count(*)::numeric as c from a where correct group by slot, person_id
  ), w as (
    select d.slot, p.id as person_id, power(p.fame, 1.5) / sum(power(p.fame, 1.5)) over (partition by d.slot) as w
    from deepcut_days d join deepcut_questions q on q.id = d.question_id
    join deepcut_people p on p.id = any (q.answers)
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
revoke execute on function public.deepcut_ensure_day(date) from public, anon, authenticated;

-- Most-given correct answers for a question (only shown once you've answered it).
create or replace function public.deepcut_top(p_day date, p_slot int, p_limit int default 5)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'share', t.share, 'count', t.c) order by t.c desc, t.name), '[]')
  from (
    select p.name, count(*) as c, round(count(*)::numeric / nullif((select count(*) from deepcut_answers x where x.day = p_day and x.slot = p_slot), 0), 4) as share
    from deepcut_answers a join deepcut_people p on p.id = a.person_id
    where a.day = p_day and a.slot = p_slot and a.correct
    group by p.name order by count(*) desc, p.name limit p_limit
  ) t
$$;
revoke execute on function public.deepcut_top(date, int, int) from public, anon, authenticated;

-- Today's questions (no answers), with your answers so far.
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
          'name', coalesce(p.name, a.raw), 'correct', a.correct, 'points', s.points, 'share', s.share) end
      ) order by d.slot)
      from deepcut_days d join deepcut_questions q on q.id = d.question_id
      left join deepcut_answers a on a.day = d.day and a.slot = d.slot and a.user_id = v_uid
      left join deepcut_people p on p.id = a.person_id
      left join deepcut_scored(v_day) s on s.user_id = v_uid and s.slot = d.slot
      where d.day = v_day), '[]')
  );
end $$;

-- Answer one question (once). p_answer: a name (or names-list id); null = pass.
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
  return jsonb_build_object(
    'correct', v_correct,
    'name', coalesce(v_person.name, nullif(trim(p_answer), '')),
    'points', v_s.points,
    'share', v_s.share,
    'answered', (select count(*) from deepcut_answers where day = v_day and slot = p_slot),
    'top', deepcut_top(v_day, p_slot, 5),
    'pool', cardinality(v_q.answers),
    'example', case when v_correct then null else (
      select p.name from deepcut_people p where p.id = any (v_q.answers) order by p.fame desc, p.name limit 1) end
  );
end $$;

-- Your day: total, how many players you beat, streak, and each question with the top answers.
create or replace function public.deepcut_results(p_day date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_day date := coalesce(p_day, deepcut_today_date());
  v_uid uuid := auth.uid();
  v_over boolean := coalesce(p_day, deepcut_today_date()) < deepcut_today_date();
  v_totals jsonb;
  v_mine int;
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
  -- streak: days in a row (ending today or yesterday) you played
  v_d := deepcut_today_date();
  if not exists (select 1 from deepcut_answers where user_id = v_uid and day = v_d) then v_d := v_d - 1; end if;
  while exists (select 1 from deepcut_answers where user_id = v_uid and day = v_d) loop
    v_streak := v_streak + 1; v_d := v_d - 1;
  end loop;
  return v_totals || jsonb_build_object(
    'day', v_day,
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
grant execute on function public.deepcut_today_date(), public.deepcut_norm(text) to authenticated, service_role;
