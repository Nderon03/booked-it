-- Which side holds the title going into a title match (0-based index into matches.sides).
-- Lets results like "A def. B" settle "does the title change hands?" without the word "retains".
alter table public.matches add column champion_side int check (champion_side is null or champion_side >= 0);
