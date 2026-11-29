-- Card re-checks (WWE changed or pulled a match) and PLEs found automatically on WWE.com.
alter table public.matches
  add column headline text,             -- the WWE.com headline the match was read from
  add column missing_since timestamptz; -- its preview vanished; removed after a grace period

alter table public.shows
  add column time_confirmed boolean not null default true, -- false for auto-found PLEs until WWE (or the admin) gives the start time
  add column ple_series text;
