-- Reminders for the web / home-screen app (Web Push). The browser's subscription is stored on
-- your own profile; only the server reads it to send "picks close soon" reminders.
alter table public.profiles add column if not exists web_push jsonb;
grant update (web_push) on public.profiles to authenticated;
