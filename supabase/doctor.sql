-- BOOKED IT check-up. Paste into the Supabase SQL editor, put YOUR sign-in email on the line
-- marked ▶, and Run. It repairs what it safely can and prints a checklist. Safe to run any time.

-- 1) Every signed-in account gets a profile (accounts made before the tables existed had none).
insert into public.profiles (id, display_name, username)
select u.id, left(coalesce(nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'New booker'), 30), 'b' || left(replace(u.id::text, '-', ''), 19)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- 2) Make you admin.  ▶ put your email between the quotes:
update public.profiles set is_admin = true
where id in (select id from auth.users where lower(email) = lower('you@example.com'));

-- 3) The checklist — every row should say ✅
select check_name, case when ok then '✅' else '❌ ' || fix end as result from (values
  ('accounts have profiles', (select count(*) from auth.users) = (select count(*) from public.profiles), 'run this file again'),
  ('at least one admin', exists (select 1 from public.profiles where is_admin), 'check the email on the ▶ line matches the one you sign in with'),
  ('update 1: core tables', to_regclass('public.shows') is not null, 'run migrations/20261201000001_init.sql'),
  ('update 2: champion side', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'matches' and column_name = 'champion_side'), 'run migrations/20261202000001_champion_side.sql'),
  ('update 3: names', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'name_set'), 'run migrations/20261203000001_profile_name_set.sql'),
  ('update 4: autopilot', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'shows' and column_name = 'cancelled'), 'run migrations/20261204000001_autopilot.sql'),
  ('update 5: card re-check & PLEs', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'matches' and column_name = 'missing_since'), 'run migrations/20261205000001_card_recheck_ple.sql'),
  ('app can read its tables', has_table_privilege('authenticated', 'public.shows', 'select') and has_table_privilege('authenticated', 'public.profiles', 'select'), 'run migrations/20261207000001_grants.sql'),
  ('lock penalties (update 8)', (select column_default from information_schema.columns where table_schema = 'public' and table_name = 'options' and column_name = 'lock_penalty') = '0', 'run migrations/20261208000001_lock_penalties.sql'),
  ('autopilot health log (update 9)', to_regclass('public.autopilot_runs') is not null, 'run migrations/20261209000001_experience.sql'),
  ('all match types (update 10)', exists (select 1 from pg_constraint where conname = 'matches_stipulation_check' and pg_get_constraintdef(oid) like '%mitb_ladder%'), 'run migrations/20261210000001_match_types.sql'),
  ('usernames', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'username'), 'run migrations/20261211000001_usernames.sql'),
  ('update 6: group host tools', exists (select 1 from pg_proc where proname = 'group_pick_progress'), 'run migrations/20261206000001_group_host_tools.sql'),
  ('DEEP CUT', to_regclass('public.deepcut_questions') is not null, 'run migrations/20261212000001_deep_cut.sql'),
  ('DEEP CUT questions loaded', case when to_regclass('public.deepcut_questions') is null then false else (xpath('/row/n/text()', query_to_xml('select count(*) as n from public.deepcut_questions where active', false, true, '')))[1]::text::int > 0 end, 'run supabase/deepcut_bank.sql'),
  ('DEEP CUT fair start', exists (select 1 from pg_proc where proname = 'deepcut_settled_at'), 'run migrations/20261213000001_deep_cut_fair_start.sql'),
  ('DEEP CUT answer list', exists (select 1 from pg_proc where proname = 'deepcut_all_answers'), 'run migrations/20261214000001_deep_cut_all_answers.sql'),
  ('confirm picks, head-to-heads, weekly league', to_regclass('public.pick_confirmations') is not null, 'run migrations/20261215000001_social.sql'),
  ('web reminders', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'web_push'), 'run migrations/20261216000001_web_push.sql'),
  ('live results', exists (select 1 from pg_proc where proname = 'live_results'), 'run migrations/20261217000001_live_results.sql'),
  ('automatic 15-minute schedule set up', case when to_regclass('cron.job') is null then false else (xpath('/row/n/text()', query_to_xml('select count(*) as n from cron.job where jobname = ''booked-it-autopilot'' and active', false, true, '')))[1]::text::int > 0 end, 'run supabase/cron.sql (step 4 earlier)'),
  ('autopilot ran by itself in the last hour', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'autopilot_runs' and column_name = 'trigger') and (xpath('/row/n/text()', query_to_xml('select count(*) as n from public.autopilot_runs where trigger = ''schedule'' and ran_at > now() - interval ''1 hour''', false, true, '')))[1]::text::int > 0, 'run supabase/cron.sql again (the schedule exists but isn''t reaching the function — usually the key or URL in step 1–2)')
) as t(check_name, ok, fix);
