-- Newer Supabase projects don't give the API roles access to new tables automatically
-- ("permission denied for table …"). Grant it explicitly. Row Level Security still decides
-- which rows anyone can see or change; the revokes below keep the write-protected tables protected.

grant usage on schema public to anon, authenticated, service_role;

-- the server (Edge Functions) can do everything
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- signed-in players: read/write through RLS…
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- …except what must only change through checked functions or the server
revoke insert, update, delete on public.picks, public.scores, public.groups, public.memberships from authenticated;
revoke all on public.notification_log from authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, spoiler_free, push_token, name_set) on public.profiles to authenticated;
revoke execute on function public.apply_settlement(uuid, jsonb, jsonb, uuid) from public, anon, authenticated;
revoke execute on function public.plan_shows(int) from public, anon, authenticated;

-- signed-out visitors get nothing from the tables (sign-in itself goes through Supabase Auth)
revoke all on all tables in schema public from anon;

-- future tables/functions follow the same rule
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
