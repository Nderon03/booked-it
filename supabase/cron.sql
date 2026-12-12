-- Run ONCE in the Supabase SQL editor, after deploying the functions:
--   npx supabase functions deploy autopilot
--   npx supabase functions deploy settle-card
--
-- 1) Store your service-role key in the encrypted Vault (Project Settings → API Keys → secret /
--    service_role). Replace the placeholder, run this line once, then delete it from the editor.
select vault.create_secret('PASTE_SERVICE_ROLE_KEY_HERE', 'booked_it_service_key');

-- 2) Your project URL (Project Settings → API). Replace <PROJECT_REF>.
select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'booked_it_url');

-- 3) Run the autopilot every 15 minutes.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobname) from cron.job where jobname in ('booked-it-autopilot', 'booked-it-auto-settle');

select cron.schedule(
  'booked-it-autopilot',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'booked_it_url') || '/functions/v1/autopilot',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'booked_it_service_key')
    ),
    body := '{"trigger": "schedule"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- Quick pass during and just after a show: results only, every 3 minutes (does nothing when no show is on).
select cron.unschedule(jobname) from cron.job where jobname = 'booked-it-live';
select cron.schedule(
  'booked-it-live',
  '*/3 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'booked_it_url') || '/functions/v1/autopilot',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'booked_it_service_key')
    ),
    body := '{"trigger": "schedule", "live_only": true}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- Check it's running:  select * from cron.job_run_details order by start_time desc limit 5;
