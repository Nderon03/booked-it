-- Run once in the Supabase SQL editor (after deploying settle-card) to collect + settle results
-- automatically every 15 minutes for shows that ended in the last 24 hours.
-- Replace <PROJECT_REF> and <SERVICE_ROLE_KEY>. Keep the key out of git.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'booked-it-auto-settle',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/settle-card',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <SERVICE_ROLE_KEY>'),
    body := '{"action":"auto"}'::jsonb
  );
  $$
);
