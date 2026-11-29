-- Usernames (like Matchday): unique, 3–20 letters/numbers/underscores, case-insensitive.
create extension if not exists citext;

alter table public.profiles add column username citext;

-- existing accounts get one from their name/email (with a number if it's taken)
do $$
declare r record; base text; candidate text; n int;
begin
  for r in select p.id, p.display_name, u.email from public.profiles p join auth.users u on u.id = p.id where p.username is null loop
    base := left(lower(regexp_replace(coalesce(nullif(split_part(coalesce(r.email, ''), '@', 1), ''), r.display_name, 'booker'), '[^a-zA-Z0-9_]', '', 'g')), 15);
    if char_length(base) < 3 then base := 'booker'; end if;
    candidate := base; n := 0;
    while exists (select 1 from public.profiles where username = candidate) loop
      n := n + 1; candidate := base || n;
    end loop;
    update public.profiles set username = candidate where id = r.id;
  end loop;
end $$;

alter table public.profiles alter column username set not null;
alter table public.profiles add constraint profiles_username_key unique (username);
alter table public.profiles add constraint username_format check (username ~ '^[a-zA-Z0-9_]{3,20}$');

-- new accounts: username + name from sign-up (or Google's name); a free fallback username if needed
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '');
  v_wanted text := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', ''), '[^a-zA-Z0-9_]', '', 'g'));
  v_base text;
  v_username text;
  v_try int := 0;
begin
  v_base := left(coalesce(nullif(v_wanted, ''), lower(regexp_replace(coalesce(v_name, split_part(coalesce(new.email, ''), '@', 1), 'booker'), '[^a-zA-Z0-9_]', '', 'g'))), 15);
  if char_length(v_base) < 3 then v_base := 'booker'; end if;
  v_username := case when char_length(v_wanted) between 3 and 20 then v_wanted else v_base end;
  while exists (select 1 from public.profiles where username = v_username) loop
    v_try := v_try + 1;
    v_username := v_base || lpad(floor(random() * 10000)::int::text, 4, '0');
    if v_try > 20 then v_username := 'b' || left(replace(new.id::text, '-', ''), 19); exit; end if;
  end loop;
  insert into public.profiles (id, display_name, username, name_set)
  values (
    new.id,
    left(coalesce(v_name, nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New booker'), 30),
    v_username,
    v_name is not null
  )
  on conflict do nothing;
  return new;
end $$;

-- live "is this username free?" for the sign-up form (no other information is revealed)
create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_username ~ '^[a-zA-Z0-9_]{3,20}$' and not exists (select 1 from public.profiles where username = p_username::citext)
$$;
grant execute on function public.username_available(text) to anon, authenticated;

grant update (display_name, spoiler_free, push_token, name_set, username) on public.profiles to authenticated;
