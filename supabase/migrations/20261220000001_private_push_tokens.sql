-- Push details are private. Everyone could read every profile column, including push_token and
-- web_push (the address a phone/browser gets notifications on). Now signed-in users can read every
-- column EXCEPT those two; the notification senders use the service role and are unaffected.
--
-- Deploy the app BEFORE applying this: older app builds read profiles with select('*'), which
-- this makes fail. New profile columns must be added to the grant below to be readable.
revoke select on public.profiles from anon, authenticated;
grant select (id, display_name, is_admin, spoiler_free, created_at, name_set, username,
              showcase, card_color, card_emblem, catchphrase, fav_wrestler)
  on public.profiles to authenticated;
