-- Players can see upcoming auto-created shows ("Card coming soon") — their matches and questions
-- stay hidden until the card is published. Plus an autopilot run log for the health panel.

drop policy if exists shows_read on public.shows;
create policy shows_read on public.shows for select to authenticated
  using ((not cancelled and (status <> 'draft' or auto_managed)) or public.is_admin());

create table public.autopilot_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  log jsonb not null default '[]'
);
create index autopilot_runs_ran_at on public.autopilot_runs (ran_at desc);
alter table public.autopilot_runs enable row level security;
create policy runs_admin_read on public.autopilot_runs for select to authenticated using (public.is_admin());
grant select on public.autopilot_runs to authenticated;
grant all on public.autopilot_runs to service_role;
