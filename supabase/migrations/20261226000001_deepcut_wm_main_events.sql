-- DEEP CUT: the WrestleMania main-event questions, corrected from Wikipedia's "List of WrestleMania
-- main events" (both nights of every two-night WrestleMania count: Night 1 is a main event too).
-- The old lists missed Sami Zayn (he was stored only as the team "Kevin Owens and Sami Zayn") and
-- "Stone Cold" Steve Austin, and held things that aren't wrestlers ("Iron Man match", "TBA",
-- special guest referees). Answers already given that the new lists accept are marked right.
-- Nobody loses an answer that was marked right before.
do $$
declare
  -- everyone who wrestled in a main event, with the year (both nights from WrestleMania 36 on)
  me jsonb := '[
    ["hulk hogan",1985],["mr t",1985],["roddy piper",1985],["paul orndorff",1985],
    ["hulk hogan",1986],["king kong bundy",1986],["hulk hogan",1987],["andre the giant",1987],
    ["randy savage",1988],["ted dibiase",1988],["randy savage",1989],["hulk hogan",1989],
    ["hulk hogan",1990],["ultimate warrior",1990],["sgt slaughter",1991],["hulk hogan",1991],
    ["hulk hogan",1992],["sycho sid",1992],["sid eudy",1992],["bret hart",1993],["yokozuna wrestler",1993],["hulk hogan",1993],
    ["yokozuna wrestler",1994],["bret hart",1994],["bam bam bigelow",1995],["lawrence taylor",1995],
    ["bret hart",1996],["shawn michaels",1996],["sycho sid",1997],["sid eudy",1997],["undertaker",1997],
    ["shawn michaels",1998],["steve austin",1998],["dwayne johnson",1999],["steve austin",1999],
    ["triple h",2000],["dwayne johnson",2000],["big show",2000],["mick foley",2000],["dwayne johnson",2001],["steve austin",2001],
    ["chris jericho",2002],["triple h",2002],["kurt angle",2003],["brock lesnar",2003],
    ["triple h",2004],["chris benoit",2004],["shawn michaels",2004],["triple h",2005],["dave bautista",2005],
    ["john cena",2006],["triple h",2006],["john cena",2007],["shawn michaels",2007],["edge wrestler",2008],["undertaker",2008],
    ["triple h",2009],["randy orton",2009],["undertaker",2010],["shawn michaels",2010],["miz",2011],["john cena",2011],
    ["john cena",2012],["dwayne johnson",2012],["dwayne johnson",2013],["john cena",2013],["randy orton",2014],["dave bautista",2014],["daniel bryan",2014],
    ["brock lesnar",2015],["roman reigns",2015],["seth rollins",2015],["triple h",2016],["roman reigns",2016],
    ["undertaker",2017],["roman reigns",2017],["brock lesnar",2018],["roman reigns",2018],
    ["ronda rousey",2019],["charlotte flair",2019],["becky lynch",2019],
    ["undertaker",2020],["aj styles",2020],["brock lesnar",2020],["drew mcintyre",2020],
    ["sasha banks",2021],["bianca belair",2021],["roman reigns",2021],["edge wrestler",2021],["daniel bryan",2021],
    ["kevin owens",2022],["steve austin",2022],["brock lesnar",2022],["roman reigns",2022],
    ["jey uso",2023],["jimmy uso",2023],["kevin owens",2023],["sami zayn",2023],["roman reigns",2023],["cody rhodes",2023],
    ["dwayne johnson",2024],["roman reigns",2024],["cody rhodes",2024],["seth rollins",2024],
    ["roman reigns",2025],["cm punk",2025],["seth rollins",2025],["cody rhodes",2025],["john cena",2025],
    ["cody rhodes",2026],["randy orton",2026],["cm punk",2026],["roman reigns",2026]
  ]';
  ids text[];
  missing text[];
  q record;
  want text[];
  hof text[];
begin
  -- nothing to fix where DEEP CUT hasn't been loaded (a fresh or test database)
  if not exists (select 1 from deepcut_questions where key like 'wm:main%')
     or not exists (select 1 from deepcut_people) then return; end if;
  -- people are stored by a normalised key; find each one (some keys carry "the")
  create temp table wm_me on commit drop as
    select coalesce(p1.id, p2.id) as id, e->>0 as k, (e->>1)::int as yr
    from jsonb_array_elements(me) e
    left join deepcut_people p1 on p1.id = e->>0
    left join deepcut_people p2 on p2.id = 'the ' || (e->>0);
  select array_agg(distinct k) into missing from wm_me where id is null;
  if missing is not null then raise exception 'DEEP CUT people not found: %', missing; end if;

  select array_agg(distinct id::text) into hof from deepcut_people p
  where p.id = any (select unnest(answers) from deepcut_questions where key in ('hof:any', 'hof:celebrity', 'hof:legacy'));

  for q in select id, key, answers from deepcut_questions where key in ('wm:main', 'wm:main80s90s', 'wm:main2010s', 'wm:main2020s', 'wm:main+hof') loop
    select array_agg(distinct id::text) into want from wm_me
    where case q.key
      when 'wm:main80s90s' then yr < 2000
      when 'wm:main2010s' then yr between 2010 and 2019
      when 'wm:main2020s' then yr >= 2020
      when 'wm:main+hof' then id::text = any (hof)
      else true end;
    update deepcut_questions set answers = want::text[] where id = q.id;
    -- answers already given that now count
    update deepcut_answers set correct = true where question_id = q.id and not correct and person_id = any (want);
  end loop;
end $$;
