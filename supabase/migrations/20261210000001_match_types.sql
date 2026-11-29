-- More match types: Money in the Bank, Elimination Chamber, Survivor Series (teams), WarGames,
-- battle royals, gauntlets, Hell in a Cell, TLC.
alter table public.matches drop constraint if exists matches_stipulation_check;
alter table public.matches add constraint matches_stipulation_check check (stipulation in (
  'standard', 'no_dq', 'ladder', 'cage', 'hell_in_a_cell', 'tlc', 'i_quit', 'last_man_standing', 'submission_match',
  'elimination', 'survivor_series', 'elimination_chamber', 'wargames', 'mitb_ladder', 'battle_royal', 'gauntlet', 'rumble'
));
