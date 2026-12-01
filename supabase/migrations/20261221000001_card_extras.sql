-- Player card extras: the art beside your name (medallion / mask / title belt), an arena pattern,
-- an animated effect and an earned title. These columns only hold your CHOICES: what you've
-- unlocked (by level) and which titles you've earned (by badge) are checked whenever the card is
-- shown, so nothing can be faked through the API.
alter table public.profiles
  add column if not exists card_art text,
  add column if not exists card_pattern text,
  add column if not exists card_effect text,
  add column if not exists card_title text;

alter table public.profiles drop constraint if exists profiles_card_extras_check;
alter table public.profiles add constraint profiles_card_extras_check check (
  (card_art is null or card_art ~ '^[a-z_]{2,20}$')
  and (card_pattern is null or card_pattern ~ '^[a-z_]{2,20}$')
  and (card_effect is null or card_effect ~ '^[a-z_]{2,20}$')
  and (card_title is null or card_title ~ '^[a-z_]{2,30}$')
);
grant update (card_art, card_pattern, card_effect, card_title) on public.profiles to authenticated;
-- profiles are readable column by column (push details stay private): add the new ones
grant select (card_art, card_pattern, card_effect, card_title) on public.profiles to authenticated;
