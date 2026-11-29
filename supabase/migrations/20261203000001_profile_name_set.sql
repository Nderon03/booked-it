-- New players get a name from their email; this flag lets the app ask them once to pick a real one.
alter table public.profiles add column name_set boolean not null default false;
grant update (name_set) on public.profiles to authenticated;

-- Google sign-ups arrive with a real name: use it and don't ask again.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '');
begin
  insert into public.profiles (id, display_name, name_set)
  values (
    new.id,
    left(coalesce(split_part(v_name, ' ', 1), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'New booker'), 30),
    v_name is not null
  )
  on conflict do nothing;
  return new;
end $$;
