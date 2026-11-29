-- Group hosts (the member with role 'owner') can manage their group; members see who has picked.

create or replace function public.is_host(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where group_id = g and user_id = auth.uid() and role = 'owner' and left_at is null)
$$;

-- Who in the group has made picks for a show (counts only — what they picked stays hidden until the bell).
create or replace function public.group_pick_progress(p_group uuid, p_show uuid)
returns table (user_id uuid, picks int, has_lock boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member(p_group) then raise exception 'not_a_member' using errcode = '42501'; end if;
  return query
    select m.user_id,
           (select count(*)::int from public.picks p where p.user_id = m.user_id and p.show_id = p_show),
           exists (select 1 from public.picks p where p.user_id = m.user_id and p.show_id = p_show and p.is_lock)
    from public.memberships m
    where m.group_id = p_group and m.left_at is null;
end $$;

create or replace function public.rename_group(p_group uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_host(p_group) then raise exception 'host_only' using errcode = '42501'; end if;
  if char_length(trim(p_name)) not between 1 and 40 then raise exception 'invalid_name' using errcode = '22023'; end if;
  update public.groups set name = trim(p_name) where id = p_group;
end $$;

create or replace function public.remove_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_host(p_group) then raise exception 'host_only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'cannot_remove_self' using errcode = '22023'; end if;
  update public.memberships set left_at = now() where group_id = p_group and user_id = p_user and left_at is null;
end $$;

create or replace function public.reset_invite_code(p_group uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_host(p_group) then raise exception 'host_only' using errcode = '42501'; end if;
  loop
    v_code := public.gen_invite_code();
    exit when not exists (select 1 from public.groups where invite_code = v_code);
  end loop;
  update public.groups set invite_code = v_code where id = p_group;
  return v_code;
end $$;

create or replace function public.make_host(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_host(p_group) then raise exception 'host_only' using errcode = '42501'; end if;
  if not exists (select 1 from public.memberships where group_id = p_group and user_id = p_user and left_at is null) then
    raise exception 'not_a_member' using errcode = 'P0002';
  end if;
  update public.memberships set role = 'member' where group_id = p_group and user_id = auth.uid();
  update public.memberships set role = 'owner' where group_id = p_group and user_id = p_user;
end $$;

create or replace function public.delete_group(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_host(p_group) then raise exception 'host_only' using errcode = '42501'; end if;
  delete from public.groups where id = p_group; -- memberships and group scores go with it; picks are personal and stay
end $$;

-- A host who leaves hands the group to the longest-standing member (so a group is never host-less).
create or replace function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_next uuid;
begin
  if public.is_host(p_group) then
    select user_id into v_next from public.memberships
      where group_id = p_group and user_id <> auth.uid() and left_at is null order by joined_at limit 1;
    if v_next is not null then
      update public.memberships set role = 'owner' where group_id = p_group and user_id = v_next;
    end if;
    update public.memberships set role = 'member' where group_id = p_group and user_id = auth.uid();
  end if;
  update public.memberships set left_at = now() where group_id = p_group and user_id = auth.uid() and left_at is null;
end $$;

grant execute on function public.is_host(uuid), public.group_pick_progress(uuid, uuid), public.rename_group(uuid, text),
  public.remove_member(uuid, uuid), public.reset_invite_code(uuid), public.make_host(uuid, uuid), public.delete_group(uuid),
  public.leave_group(uuid) to authenticated;
