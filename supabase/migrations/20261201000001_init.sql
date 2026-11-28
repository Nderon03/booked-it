-- BOOKED IT — core schema.
-- Principles:
--  * Picks can only be made through submit_pick(), which enforces the lock on the server clock.
--  * Other people's picks are invisible until the question locks.
--  * Scores are derived (written only by the settle function, recomputed from scratch each time).
--  * Results never come from one unverified source: see result_reports + the settle function.

create extension if not exists pgcrypto;

-- ── Profiles ────────────────────────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'New booker' check (char_length(display_name) between 1 and 30),
  is_admin boolean not null default false,
  spoiler_free boolean not null default true,
  push_token text,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New booker'))
  on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- ── Seasons, shows, matches ─────────────────────────────────────────────────────────────────
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);

create type public.show_kind as enum ('raw', 'smackdown', 'ple', 'futures');
create type public.show_status as enum ('draft', 'published', 'settled');

create table public.shows (
  id uuid primary key default gen_random_uuid(),
  kind public.show_kind not null,
  title text not null,
  -- the bell (live) or, for futures, the event start the futures depend on
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- pre-taped shows lock when taping starts, not when they air
  taping_starts_at timestamptz,
  -- admin emergency lock (spoilers leaked)
  locked_early_at timestamptz,
  -- picks close at the earliest of these (least() ignores nulls)
  locks_at timestamptz generated always as (least(starts_at, taping_starts_at, locked_early_at)) stored,
  -- when picks open (futures early-call bonus counts from here)
  opens_at timestamptz,
  status public.show_status not null default 'draft',
  settled_at timestamptz,
  -- results pages the collector reads (two or more independent sources)
  result_source_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index shows_starts_idx on public.shows (starts_at);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows (id) on delete cascade,
  key text not null,
  sort int not null default 0,
  stipulation text not null default 'standard'
    check (stipulation in ('standard','no_dq','ladder','cage','i_quit','last_man_standing','submission_match','elimination','rumble')),
  name text,
  -- [{ "label": "A & B", "names": ["A", "B"] }, ...]
  sides jsonb not null default '[]' check (jsonb_typeof(sides) = 'array'),
  title_name text,
  is_title_match boolean not null default false,
  is_kickoff boolean not null default false,
  -- futures shows only: each row is one future; it settles from this question on another show
  mirror_show_id uuid references public.shows (id) on delete set null,
  mirror_question_key text,
  unique (show_id, key)
);

-- ── Questions and options ───────────────────────────────────────────────────────────────────
create type public.question_status as enum ('open', 'settled', 'void');

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null references public.shows (id) on delete cascade,
  key text not null,
  match_key text,
  kind text not null,
  prompt text not null,
  sort int not null default 0,
  lockable boolean not null default true,
  admin_confirm_only boolean not null default false,
  multi_correct boolean not null default false,
  early_bonus boolean not null default false,
  derived text check (derived in ('title_changes_count', 'any_dq', 'mirror')),
  -- futures: the event question this one copies its answer from
  mirror_of uuid references public.questions (id) on delete set null,
  status public.question_status not null default 'open',
  correct_option_ids uuid[] not null default '{}',
  void_reason text,
  resolved_by text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (show_id, key)
);
create index questions_show_idx on public.questions (show_id);

create table public.options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  key text not null,
  label text not null,
  points int not null check (points between 0 and 200),
  lock_penalty int not null default 5 check (lock_penalty between 0 and 200),
  is_catch_all boolean not null default false,
  sort int not null default 0,
  unique (question_id, key)
);

-- ── Picks ───────────────────────────────────────────────────────────────────────────────────
create table public.picks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  option_id uuid not null references public.options (id) on delete cascade,
  show_id uuid not null references public.shows (id) on delete cascade,
  is_lock boolean not null default false,
  picked_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index picks_question_idx on public.picks (question_id);
-- one Lock per person per card
create unique index picks_one_lock_per_show on public.picks (user_id, show_id) where is_lock;

-- ── Groups ──────────────────────────────────────────────────────────────────────────────────
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  invite_code text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.memberships (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (group_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where group_id = g and user_id = auth.uid() and left_at is null)
$$;

-- ── Results, scores, reveals, storyline, audit ──────────────────────────────────────────────
create table public.result_reports (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  source text not null,
  -- ["option-uuid", ...] | "void" | null (source can't tell)
  answer jsonb,
  evidence text,
  is_admin boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index result_reports_question_idx on public.result_reports (question_id);

create table public.scores (
  show_id uuid not null references public.shows (id) on delete cascade,
  -- null = the global league
  group_id uuid references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  points int not null,
  correct int not null,
  bold_correct int not null,
  first_pick_at timestamptz not null,
  breakdown jsonb not null default '[]'
);
create unique index scores_unique on public.scores (show_id, group_id, user_id) nulls not distinct;
create index scores_group_idx on public.scores (group_id);

create table public.reveals (
  user_id uuid not null references public.profiles (id) on delete cascade,
  show_id uuid not null references public.shows (id) on delete cascade,
  revealed_at timestamptz not null default now(),
  primary key (user_id, show_id)
);

create table public.storyline (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('champion', 'mitb')),
  title text not null,           -- "World Heavyweight Championship" or "men's briefcase"
  holder text not null,
  since date,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  show_id uuid references public.shows (id) on delete set null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ── Row level security ──────────────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.shows enable row level security;
alter table public.matches enable row level security;
alter table public.questions enable row level security;
alter table public.options enable row level security;
alter table public.picks enable row level security;
alter table public.groups enable row level security;
alter table public.memberships enable row level security;
alter table public.result_reports enable row level security;
alter table public.scores enable row level security;
alter table public.reveals enable row level security;
alter table public.storyline enable row level security;
alter table public.audit_log enable row level security;

create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- people can change only these columns of their own profile (never is_admin)
revoke update on public.profiles from authenticated, anon;
grant update (display_name, spoiler_free, push_token) on public.profiles to authenticated;

create policy seasons_read on public.seasons for select to authenticated using (true);
create policy seasons_admin on public.seasons for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy shows_read on public.shows for select to authenticated using (status <> 'draft' or public.is_admin());
create policy shows_admin on public.shows for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy matches_read on public.matches for select to authenticated
  using (exists (select 1 from public.shows s where s.id = show_id and (s.status <> 'draft' or public.is_admin())));
create policy matches_admin on public.matches for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy questions_read on public.questions for select to authenticated
  using (exists (select 1 from public.shows s where s.id = show_id and (s.status <> 'draft' or public.is_admin())));
create policy questions_admin on public.questions for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy options_read on public.options for select to authenticated
  using (exists (select 1 from public.questions q join public.shows s on s.id = q.show_id where q.id = question_id and (s.status <> 'draft' or public.is_admin())));
create policy options_admin on public.options for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- your own picks always; anyone's once the card has locked (that's the reveal)
create policy picks_read on public.picks for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or exists (select 1 from public.shows s where s.id = show_id and s.locks_at <= now()));
-- no direct writes: picks go through submit_pick / clear_pick
revoke insert, update, delete on public.picks from authenticated, anon;

create policy groups_read on public.groups for select to authenticated using (public.is_member(id) or public.is_admin());
create policy memberships_read on public.memberships for select to authenticated using (public.is_member(group_id) or user_id = auth.uid());
revoke insert, update, delete on public.groups, public.memberships from authenticated, anon;

create policy reports_admin on public.result_reports for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy scores_read on public.scores for select to authenticated using (group_id is null or public.is_member(group_id));
revoke insert, update, delete on public.scores from authenticated, anon;

create policy reveals_own on public.reveals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy storyline_read on public.storyline for select to authenticated using (true);
create policy storyline_admin on public.storyline for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy audit_admin on public.audit_log for select to authenticated using (public.is_admin());

-- ── RPCs ────────────────────────────────────────────────────────────────────────────────────

-- Make or change a pick. The lock is enforced here on the server clock.
create function public.submit_pick(p_question uuid, p_option uuid, p_lock boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  q record;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select qu.id, qu.show_id, qu.lockable, qu.status, s.locks_at, s.status as show_status, s.opens_at
    into q from public.questions qu join public.shows s on s.id = qu.show_id where qu.id = p_question;
  if q.id is null or q.show_status = 'draft' then raise exception 'question_not_found' using errcode = 'P0002'; end if;
  if now() >= q.locks_at or q.status <> 'open' or q.show_status <> 'published' then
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

create function public.clear_pick(p_question uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.questions qu join public.shows s on s.id = qu.show_id where qu.id = p_question and now() >= s.locks_at) then
    raise exception 'picks_locked' using errcode = 'P0001';
  end if;
  delete from public.picks where user_id = auth.uid() and question_id = p_question;
end $$;

create function public.gen_invite_code() returns text language sql volatile as $$
  -- no 0/O/1/I so codes are easy to read out
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, 6)
$$;

create function public.create_group(p_name text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g public.groups; v_code text;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if (select count(*) from public.memberships where user_id = auth.uid() and left_at is null) >= 20 then
    raise exception 'too_many_groups' using errcode = 'P0001';
  end if;
  loop
    v_code := public.gen_invite_code();
    exit when not exists (select 1 from public.groups where invite_code = v_code);
  end loop;
  insert into public.groups (name, invite_code, created_by) values (trim(p_name), v_code, auth.uid()) returning * into g;
  insert into public.memberships (group_id, user_id, role) values (g.id, auth.uid(), 'owner');
  return g;
end $$;

create function public.join_group(p_code text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  select * into g from public.groups where invite_code = upper(trim(p_code));
  if g.id is null then raise exception 'invalid_code' using errcode = 'P0002', hint = 'That invite code does not exist.'; end if;
  if (select count(*) from public.memberships where group_id = g.id and left_at is null) >= 100 then
    raise exception 'group_full' using errcode = 'P0001';
  end if;
  insert into public.memberships (group_id, user_id) values (g.id, auth.uid())
  on conflict (group_id, user_id) do update
    set joined_at = case when public.memberships.left_at is null then public.memberships.joined_at else now() end,
        left_at = null;
  return g;
end $$;

-- name preview for an invite link, without joining
create function public.group_preview(p_code text) returns table (name text, members bigint)
language sql stable security definer set search_path = public as $$
  select g.name, (select count(*) from public.memberships m where m.group_id = g.id and m.left_at is null)
  from public.groups g where g.invite_code = upper(trim(p_code))
$$;

create function public.leave_group(p_group uuid) returns void
language sql security definer set search_path = public as $$
  update public.memberships set left_at = now() where group_id = p_group and user_id = auth.uid() and left_at is null
$$;

-- The reveal: how a group (or everyone, when p_group is null) split on each question. Only after the lock.
create function public.pick_split(p_show uuid, p_group uuid default null)
returns table (question_id uuid, option_id uuid, picks bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.shows where id = p_show and locks_at <= now()) then
    raise exception 'not_locked_yet' using errcode = 'P0001';
  end if;
  if p_group is not null and not public.is_member(p_group) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return query
    select pk.question_id, pk.option_id, count(*)
    from public.picks pk
    where pk.show_id = p_show
      and (p_group is null or pk.user_id in (select m.user_id from public.memberships m where m.group_id = p_group and m.left_at is null))
    group by pk.question_id, pk.option_id;
end $$;

-- Written by the settle Edge Function (service role) in one transaction: question answers + scores.
create function public.apply_settlement(p_show uuid, p_questions jsonb, p_scores jsonb, p_actor uuid)
returns void language plpgsql security definer set search_path = public as $$
declare item jsonb;
begin
  for item in select * from jsonb_array_elements(p_questions) loop
    update public.questions set
      status = (item->>'status')::public.question_status,
      correct_option_ids = coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(item->'correct_option_ids') x), '{}'),
      void_reason = item->>'void_reason',
      resolved_by = item->>'resolved_by',
      resolved_at = now()
    where id = (item->>'id')::uuid and show_id = p_show;
  end loop;
  delete from public.scores where show_id = p_show;
  insert into public.scores (show_id, group_id, user_id, points, correct, bold_correct, first_pick_at, breakdown)
  select p_show, nullif(s->>'group_id', '')::uuid, (s->>'user_id')::uuid, (s->>'points')::int, (s->>'correct')::int,
         (s->>'bold_correct')::int, (s->>'first_pick_at')::timestamptz, coalesce(s->'breakdown', '[]')
  from jsonb_array_elements(p_scores) s;
  update public.shows set status = 'settled', settled_at = now() where id = p_show;
  insert into public.audit_log (actor, action, show_id, details)
  values (p_actor, 'settle', p_show, jsonb_build_object('questions', jsonb_array_length(p_questions), 'scores', jsonb_array_length(p_scores)));
end $$;
revoke execute on function public.apply_settlement(uuid, jsonb, jsonb, uuid) from public, anon, authenticated;

grant execute on function public.submit_pick(uuid, uuid, boolean), public.clear_pick(uuid), public.create_group(text),
  public.join_group(text), public.group_preview(text), public.leave_group(uuid), public.pick_split(uuid, uuid) to authenticated;
