/**
 * DEEP CUT question bank: Wikipedia championship pages in, SQL out. Pure (no file or network access),
 * so the same code runs from the command line (build.mjs) and in the cloud (where Wikipedia is reachable).
 * Nothing is typed in by hand: if a table changes shape the build fails instead of guessing.
 * Every question needs at least 8 accepted answers (MIN_ANSWERS): fewer and everyone knows them all.
 */
import { tables, col } from './wikitable.mjs';

export const MIN_ANSWERS = 8;
/** Each Wikipedia article, keyed as read() asks for it (fetch.sh saves <key>.html). */
export const SRC = {
  wwe_champ: 'List_of_WWE_Champions', whc: 'List_of_World_Heavyweight_Champions_(WWE)', ic: 'List_of_WWE_Intercontinental_Champions',
  us: 'List_of_WWE_United_States_Champions', women: "List_of_WWE_Women%27s_Champions", rumble: 'Royal_Rumble_match',
  mitb: 'List_of_Money_in_the_Bank_ladder_matches', hof: 'WWE_Hall_of_Fame',
  women_world: "List_of_Women%27s_World_Champions_(WWE)", divas: 'List_of_WWE_Divas_Champions', women_orig: "List_of_WWE_Women%27s_Champions_(1956%E2%80%932010)",
  whc_old: 'List_of_World_Heavyweight_Champions_(WWE,_2002%E2%80%932013)', nxt: 'List_of_NXT_Champions', nxt_women: "List_of_NXT_Women%27s_Champions",
  nxt_na: 'List_of_NXT_North_American_Champions', cruiser: 'List_of_WWE_Cruiserweight_Champions', hardcore: 'List_of_WWE_Hardcore_Champions',
  european: 'List_of_WWE_European_Champions', tag_world: 'List_of_World_Tag_Team_Champions_(WWE)', tag_wwe: 'List_of_WWE_Tag_Team_Champions',
  women_tag: "List_of_WWE_Women%27s_Tag_Team_Champions", andre: 'Andr%C3%A9_the_Giant_Memorial_Trophy', wm_main: 'List_of_WrestleMania_main_events',
};
export const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();

/** read(key) returns the HTML of the page fetch.sh saves as <key>.html; PAGES lists them. */
export function buildBank(read) {
  const WIKI = 'https://en.wikipedia.org/wiki/';

  const clean = (page) => page.replace(/\s*\((?:\d{4})\s*[-\u2013]\s*(?:\d{4}|present)?\)$/i, '').replace(/\s*\((?:professional )?(?:wrestler|wrestling|wrestlers|tag team|stable|entertainer|actor|announcer|commentator|referee|manager|American football|basketball|boxer|musician|singer|rapper)[^)]*\)$/i, '').trim();

  // ---- people -----------------------------------------------------------------------------
  const people = new Map(); // key -> { key, name, aliases:Set, fame }
  function person(cell) {
    const l = cell?.links?.[0];
    if (!l) return null;
    if (/^(List of|WWE|World Wrestling|National Wrestling|Vacant|\d{4})/.test(l.page) && !/^WWE Hall/.test(l.page)) {
      if (!/wrestler/.test(l.page)) return null;
    }
    const key = norm(l.page);
    if (!key || /vacat|deactivat|tournament|draft|championship|wrestlemania|summerslam|royal rumble|money in the bank/.test(key)) return null;
    let p = people.get(key);
    if (!p) people.set(key, (p = { key, name: clean(l.page), aliases: new Set(), fame: 0 }));
    for (const a of [l.page, clean(l.page), l.text, cell.text.split('\n')[0]]) if (a && norm(a).length > 1) p.aliases.add(norm(a));
    p.fame++;
    return key;
  }
  /** A group with no page of its own, known by its name. */
  function named(name) {
    const key = norm(name);
    if (!key) return null;
    let p = people.get(key);
    if (!p) people.set(key, (p = { key, name, aliases: new Set([key]), fame: 0 }));
    p.fame++;
    return key;
  }
  const year = (t) => +((t ?? '').match(/(1[89]\d\d|20\d\d)/g) ?? []).pop() || null;
  const need = (cond, what) => { if (!cond) throw new Error('Table changed shape: ' + what); };

  // ---- champions ----------------------------------------------------------------------------
  function reigns(file, label) {
    const ts = tables(read(file));
    const t = ts.find((t) => t.rows.length > 6 && col(t.rows, /^Champion/) >= 0 && col(t.rows, /^Date/) >= 0);
    need(t, label + ' reigns');
    const [ci, di, ei] = [col(t.rows, /^Champion/), col(t.rows, /^Date/), col(t.rows, /^Event/)];
    const out = [];
    for (const r of t.rows) {
      const c = r[ci];
      if (!c || c.th || c === r[di]) continue; // headers + full-width era rows
      const who = person(c);
      const y = year(r[di]?.text);
      if (who && y) out.push({ who, year: y, event: r[ei]?.text ?? '' });
    }
    need(out.length >= 5, label + ' rows');
    const combined = ts.find((t) => col(t.rows, /^Rank/) >= 0 && col(t.rows, /reigns/i) >= 0 && t.rows.length > 3);
    // combined days held, per person (from the "Combined reigns" table)
    const days = new Map();
    if (combined) {
      const wi = col(combined.rows, /^(Wrestler|Champion)/);
      const dd = col(combined.rows, /^Combined\s*days$/i) >= 0 ? col(combined.rows, /^Combined\s*days$/i) : col(combined.rows, /^Combined\s*days/i);
      for (const r of combined.rows) {
        if (!r[wi] || r[wi].th) continue;
        const who = person(r[wi]);
        const n = parseInt((r[dd]?.text ?? '').replace(/[^0-9]/g, ''), 10);
        if (who && Number.isFinite(n)) days.set(who, n);
      }
    }
    return { reigns: out, combined: !!combined, days };
  }
  /** Everyone in a tag title's "By wrestler" table (the individuals, not the teams). */
  function tagHolders(file, label) {
    const ts = tables(read(file));
    const t = ts.find((t) => t.heading === 'By wrestler' && col(t.rows, /^Wrestler/) >= 0);
    need(t, label + ' by wrestler');
    const wi = col(t.rows, /^Wrestler/);
    const ri = col(t.rows, /reigns/i);
    const out = [];
    for (const r of t.rows) {
      if (!r[wi] || r[wi].th) continue;
      const who = person(r[wi]);
      if (who) out.push({ who, reigns: parseInt(r[ri]?.text ?? '1', 10) || 1 });
    }
    need(out.length >= 10, label + ' rows');
    return out;
  }
  const times = (t) => t.reigns.reduce((m, r) => m.set(canon(r.who), (m.get(canon(r.who)) ?? 0) + 1), new Map());
  const titles = {
    wwe: { ...reigns('wwe_champ', 'WWE Championship'), name: 'WWE Championship', src: SRC.wwe_champ },
    whc: { ...reigns('whc', 'World Heavyweight Championship'), name: 'World Heavyweight Championship (2023–)', src: SRC.whc },
    ic: { ...reigns('ic', 'Intercontinental Championship'), name: 'Intercontinental Championship', src: SRC.ic },
    us: { ...reigns('us', 'United States Championship'), name: 'United States Championship', src: SRC.us },
    // 2016 lineages, swapped between brands in 2023: this one began as the Raw Women's Championship…
    women: { ...reigns('women', "Women's Championship"), name: "WWE Women's Championship (the title that began as Raw Women's in 2016)", src: SRC.women },
    // …and this one began as the SmackDown Women's Championship (first champion: Becky Lynch, 2016)
    women_world: { ...reigns('women_world', "Women's World Championship"), name: "Women's World Championship (the title that began as SmackDown Women's in 2016)", src: SRC.women_world },
    women_orig: { ...reigns('women_orig', "Women's Championship 1956–2010"), name: "original WWE Women's Championship (1956–2010)", src: SRC.women_orig },
    divas: { ...reigns('divas', 'Divas Championship'), name: 'Divas Championship', src: SRC.divas },
    whc_old: { ...reigns('whc_old', 'World Heavyweight Championship 2002–2013'), name: 'World Heavyweight Championship (2002–2013)', src: SRC.whc_old },
    nxt: { ...reigns('nxt', 'NXT Championship'), name: 'NXT Championship', src: SRC.nxt },
    nxt_women: { ...reigns('nxt_women', "NXT Women's Championship"), name: "NXT Women's Championship", src: SRC.nxt_women },
    nxt_na: { ...reigns('nxt_na', 'NXT North American Championship'), name: 'NXT North American Championship', src: SRC.nxt_na },
    cruiser: { ...reigns('cruiser', 'Cruiserweight Championship'), name: 'WWE Cruiserweight Championship', src: SRC.cruiser },
    hardcore: { ...reigns('hardcore', 'Hardcore Championship'), name: 'Hardcore Championship', src: SRC.hardcore },
    european: { ...reigns('european', 'European Championship'), name: 'European Championship', src: SRC.european },
  };
  const tags = {
    // team names are read here too: everyone must be known before duplicates are merged below
    tag_world: { holders: tagHolders('tag_world', 'World/Raw Tag Team Championship'), teams: teamNames('tag_world'), name: 'World (Raw) Tag Team Championship', src: SRC.tag_world },
    tag_wwe: { holders: tagHolders('tag_wwe', 'WWE (SmackDown) Tag Team Championship'), teams: teamNames('tag_wwe'), name: 'WWE (SmackDown) Tag Team Championship', src: SRC.tag_wwe },
    women_tag: { holders: tagHolders('women_tag', "Women's Tag Team Championship"), name: "WWE Women's Tag Team Championship", src: SRC.women_tag },
  };

  // ---- André the Giant Memorial Battle Royal, WrestleMania main events --------------------------
  const andre = [];
  {
    const t = tables(read('andre'))[0];
    need(t && col(t.rows, /^Winner/) >= 0, 'André winners');
    const wi = col(t.rows, /^Winner/);
    for (const r of t.rows) { if (r[wi] && !r[wi].th) { const w = person(r[wi]); if (w) andre.push(w); } }
    need(andre.length >= 8, 'André rows');
  }
  const mainEvents = [];
  {
    const t = tables(read('wm_main'))[0];
    const mi = col(t.rows, /^Main event/);
    const di = col(t.rows, /^Date/);
    need(t && mi >= 0 && di >= 0, 'WrestleMania main events');
    for (const r of t.rows) {
      const c = r[mi];
      if (!c || c.th) continue;
      const y = year(r[di]?.text);
      // a two-night WrestleMania's second row has no date of its own: it's the same year
      const yr = y ?? mainEvents.at(-1)?.year;
      // only people who wrestled: not the match type ("Iron Man match"), not "TBA", and nobody named
      // after "with" (special guest referees and enforcers)
      const before = (c.text ?? '').split(/\swith\s/)[0];
      for (const l of c.links ?? []) {
        if (/\bmatch\b|referee|enforcer|^TBA$/i.test(l.page) || (l.text && !before.includes(l.text))) continue;
        // a tag team linked as one page ("Kevin Owens and Sami Zayn"): each wrestler on their own
        const parts = / and /.test(l.text ?? '') && !/^The /.test(l.text) ? l.text.split(/ and /) : [l.text];
        for (const part of parts) {
          const who = person(parts.length > 1 ? { links: [{ page: part, text: part }], text: part } : { links: [l], text: l.text });
          if (who && yr) mainEvents.push({ who, year: yr, women: false });
        }
      }
    }
    need(mainEvents.length >= 60, 'WrestleMania main event rows');
  }

  // ---- Royal Rumble -----------------------------------------------------------------------------
  const rumble = { men: [], women: [] };
  {
    const t = tables(read('rumble'))[0];
    need(t && col(t.rows, /^Winner/) >= 0, 'Rumble winners');
    const wi = col(t.rows, /^Winner/);
    const di = col(t.rows, /^Date/);
    // header row 2 = Men | No. | Women | No.
    for (const r of t.rows.slice(2)) {
      const y = year(r[di]?.text);
      const m = person(r[wi]);
      const w = person(r[wi + 2]);
      const num = (c) => parseInt((c?.text ?? '').replace(/[^0-9]/g, ''), 10) || null;
      if (y && m) rumble.men.push({ who: m, year: y, no: num(r[wi + 1]) });
      if (y && w && r[wi + 2] !== r[wi]) rumble.women.push({ who: w, year: y, no: num(r[wi + 3]) });
    }
    need(rumble.men.length > 30 && rumble.women.length > 5, 'Rumble rows');
  }

  // ---- Money in the Bank -----------------------------------------------------------------------
  const mitb = { winners: [], cashed: [] };
  {
    const ts = tables(read('mitb'));
    const t = ts.find((t) => col(t.rows, /^Winner/) >= 0 && col(t.rows, /^Other/) >= 0);
    need(t, 'MITB matches');
    const [wi, yi, pi] = [col(t.rows, /^Winner/), col(t.rows, /^Year/), col(t.rows, /^Prize/)];
    for (const r of t.rows) {
      if (!r[wi] || r[wi] === r[pi] || r[wi].th) continue;
      // 2017: James Ellsworth grabbed the briefcase for Carmella (the win was overturned); he is not a winner
      if (/Ellsworth/.test(r[wi].links[0]?.page ?? '')) continue;
      const who = person(r[wi]);
      if (who) mitb.winners.push({ who, year: year(r[yi]?.text), women: /women/i.test(r[pi]?.text ?? '') });
    }
    for (const c of ts.filter((t) => col(t.rows, /^Case Holder/) >= 0)) {
      const hi = col(c.rows, /^Case Holder/);
      const ri = col(c.rows, /^Results/);
      for (const r of c.rows) {
        if (!r[hi] || r[hi].th) continue;
        const who = person(r[hi]);
        if (who) mitb.cashed.push({ who, won: !/^(lost|fail|no contest|did not)/i.test(r[ri]?.text ?? '') && !/unsuccessful/i.test(r[ri]?.text ?? '') });
      }
    }
    need(mitb.winners.length > 25 && mitb.cashed.length > 20, 'MITB rows');
  }

  // ---- Hall of Fame ---------------------------------------------------------------------------------
  const hof = [];
  for (const t of tables(read('hof'))) {
    const y = /^(199\d|20\d\d)$/.test(t.heading) ? +t.heading : null;
    if (!y) continue;
    const cat = col(t.rows, /^Category/);
    const ni = cat >= 0 ? col(t.rows, /^Inductee/) : col(t.rows, /^Ring name/);
    if (ni < 0) continue;
    for (const r of t.rows) {
      if (!r[ni] || r[ni].th) continue;
      const kind = cat >= 0 ? r[cat]?.text : 'Individual';
      if (!/^(Individual|Group|Celebrity|Legacy|Warrior)/i.test(kind ?? '')) continue;
      if (/^Group/i.test(kind)) {
        // "The Funks(Terry and Dory Jr.)": the group itself, plus each member for the class-of questions
        const c = r[ni];
        const groupName = c.text.split('(')[0].trim();
        const first = c.links[0];
        const who = first && norm(first.text) === norm(groupName) ? person(c) : named(groupName);
        if (who) hof.push({ who, year: y, kind: 'group' });
        for (const l of c.links.slice(first && norm(first.text) === norm(groupName) ? 1 : 0)) {
          const m = person({ links: [l], text: l.text });
          if (m) hof.push({ who: m, year: y, kind: 'member' });
        }
        continue;
      }
      const who = person(r[ni]);
      // keep the wings apart: Legacy (pioneers), Celebrity, Warrior Award are different things
      if (who) hof.push({ who, year: y, kind: /^Individual/i.test(kind) ? 'individual' : /^Legacy/i.test(kind) ? 'legacy' : /^Celebrity/i.test(kind) ? 'celebrity' : /^Warrior/i.test(kind) ? 'warrior' : 'other' });
    }
  }
  need(hof.length > 150, 'Hall of Fame rows');

  // ---- one person, one entry ------------------------------------------------------------------------
  // Pages for the same person under two names share a table alias (Daniel Bryan / Bryan Danielson);
  // a few are only linked by redirect, so they're listed. Ring names people actually type are added.
  const SAME = [['hollywood hulk hogan', 'hulk hogan'], ['stone cold steve austin', 'steve austin']];
  const RING_NAME = {
    'dwayne johnson': ['The Rock', 'Rocky Maivia'], 'dave bautista': ['Batista'], 'steve austin': ['Stone Cold Steve Austin', 'Stone Cold'],
    'bryan danielson': ['Daniel Bryan'], 'john layfield': ['JBL', 'Bradshaw'], 'bill goldberg': ['Goldberg'], 'ken anderson': ['Mr. Kennedy'],
    'mick foley': ['Mankind', 'Cactus Jack', 'Dude Love'], 'mike rotunda': ['IRS', 'Irwin R. Schyster'], 'jake hager': ['Jack Swagger'],
    'nikki cross': ['Nikki A.S.H.'], 'dustin rhodes': ['Goldust'], 'sid eudy': ['Sycho Sid', 'Sid Justice'], 'ultimate warrior': ['The Ultimate Warrior', 'Warrior'],
    'triple h': ['HHH', 'Hunter Hearst Helmsley'], 'shawn michaels': ['HBK'], 'undertaker': ['Undertaker', 'Taker'],
  };
  // shown as the name WWE fans know
  const DISPLAY = { 'dwayne johnson': 'The Rock', 'dave bautista': 'Batista', 'steve austin': 'Stone Cold Steve Austin', 'bryan danielson': 'Daniel Bryan', 'john layfield': 'JBL', 'bill goldberg': 'Goldberg', 'ken anderson': 'Mr. Kennedy', 'sid eudy': 'Sycho Sid', 'jake hager': 'Jack Swagger' };
  const parent = new Map([...people.keys()].map((k) => [k, k]));
  const find = (k) => { while (parent.get(k) !== k) k = parent.get(k); return k; };
  const union = (a, b) => { const [x, y] = [find(a), find(b)]; if (x !== y) parent.set(people.get(x).fame >= people.get(y).fame ? y : x, people.get(x).fame >= people.get(y).fame ? x : y); };
  const byAlias = new Map();
  for (const p of people.values()) for (const a of p.aliases) { if (byAlias.has(a)) union(byAlias.get(a), p.key); else byAlias.set(a, p.key); }
  for (const [a, b] of SAME) if (people.has(a) && people.has(b)) union(a, b);
  for (const p of [...people.values()]) {
    const root = find(p.key);
    if (root === p.key) continue;
    const r = people.get(root);
    for (const a of p.aliases) r.aliases.add(a);
    r.fame += p.fame;
    people.delete(p.key);
  }
  for (const p of people.values()) {
    const extra = RING_NAME[p.key] ?? [...p.aliases].flatMap((a) => RING_NAME[a] ?? []);
    for (const n of extra) p.aliases.add(norm(n));
    if (DISPLAY[p.key]) p.name = DISPLAY[p.key];
    p.aliases.add(norm(p.name));
  }
  const canon = (k) => { need(parent.has(k), 'person read after merging: ' + k); return find(k); };

  // ---- questions ----------------------------------------------------------------------------------
  const qs = [];
  const uniq = (a) => [...new Set(a)];
  function q(key, difficulty, category, prompt, answers, src, min = 4) {
    answers = uniq(answers.filter(Boolean).map(canon));
    if (answers.length < Math.max(min, MIN_ANSWERS)) return; // fewer and everyone knows them all
    qs.push({ key, difficulty, category, prompt, answers, source_url: uniq([src].flat()).map((s) => WIKI + s) });
  }
  const dec = (d) => (d < 2000 ? `the ${String(d).slice(2)}s` : `the ${d}s`);
  const holders = (k) => new Set(titles[k].reigns.map((r) => canon(r.who)));
  const both = (a, b) => [...a].filter((x) => b.has(x));
  const atEvent = (k, re) => titles[k].reigns.filter((r) => re.test(r.event)).map((r) => r.who);
  const daysAtLeast = (k, n) => [...titles[k].days].filter(([, d]) => d >= n).map(([w]) => w);
  const tagSet = (k) => new Set(tags[k].holders.map((h) => canon(h.who)));
  /** the teams (with a page of their own) from a tag title's "By team" table */
  function teamNames(file) {
    const t = tables(read(file)).find((t) => t.heading === 'By team' && col(t.rows, /^Team/) >= 0);
    need(t, file + ' by team');
    const ti = col(t.rows, /^Team/);
    const out = [];
    for (const r of t.rows) {
      const c = r[ti];
      if (!c || c.th) continue;
      const first = c.links?.[0];
      const name = c.text.split('(')[0].trim();
      // only real team names (a linked team page whose name matches), not "X and Y" pairings
      if (first && norm(first.text) === norm(name) && !/ and /i.test(name)) { const who = person({ links: [first], text: first.text }); if (who) out.push(who); }
    }
    return out;
  }

  // ── Every title: who has held it (each belt is its own question) ──
  const ANY_DIFF = { wwe: 'easy', whc: 'easy', ic: 'easy', us: 'easy', women: 'easy', women_world: 'easy', women_orig: 'medium', divas: 'medium', whc_old: 'medium', nxt: 'medium', nxt_women: 'medium', nxt_na: 'hard', cruiser: 'hard', hardcore: 'hard', european: 'hard' };
  for (const [k, t] of Object.entries(titles)) if (k !== 'whc') q(`${k}:any`, ANY_DIFF[k], k, `Name anyone who has held the ${t.name}.`, t.reigns.map((r) => r.who), t.src);

  // ── How many times ──
  for (const k of ['wwe', 'ic', 'us', 'women_orig', 'whc_old', 'women_world']) q(`${k}:3x`, 'medium', k, `Name someone who has held the ${titles[k].name} three or more times.`, [...times(titles[k])].filter(([, n]) => n >= 3).map(([w]) => w), titles[k].src);
  for (const k of ['wwe', 'ic', 'nxt', 'divas']) q(`${k}:once`, 'hard', k, `Name someone who held the ${titles[k].name} exactly once.`, [...times(titles[k])].filter(([, n]) => n === 1).map(([w]) => w), titles[k].src, 6);
  q('ic:5x', 'hard', 'ic', 'Name someone who has held the Intercontinental Championship five or more times.', [...times(titles.ic)].filter(([, n]) => n >= 5).map(([w]) => w), titles.ic.src, 3);
  q('hardcore:10x', 'hard', 'hardcore', 'Name someone who held the Hardcore Championship ten or more times.', [...times(titles.hardcore)].filter(([, n]) => n >= 10).map(([w]) => w), titles.hardcore.src, 3);

  // ── How long (combined days) ──
  q('wwe:year', 'medium', 'wwe', 'Name someone who has held the WWE Championship for a combined total of 500 days or more.', daysAtLeast('wwe', 500), titles.wwe.src);
  q('ic:year', 'hard', 'ic', 'Name someone who has held the Intercontinental Championship for a combined year (365 days) or more.', daysAtLeast('ic', 365), titles.ic.src);
  q('us:year', 'hard', 'us', 'Name someone who has held the United States Championship for a combined year or more.', daysAtLeast('us', 365), titles.us.src);
  q('women_orig:year', 'hard', 'women_orig', "Name someone who held the original Women's Championship (1956–2010) for a combined year or more.", daysAtLeast('women_orig', 365), titles.women_orig.src, 3);
  q('nxt:year', 'hard', 'nxt', 'Name someone who held the NXT Championship for a combined 300 days or more.', daysAtLeast('nxt', 300), titles.nxt.src, 3);

  // ── Where they won it ──
  q('wwe:mania', 'medium', 'events', 'Name someone who won the WWE Championship at a WrestleMania.', atEvent('wwe', /WrestleMania/i), titles.wwe.src);
  q('whc_old:mania', 'hard', 'events', 'Name someone who won the World Heavyweight Championship (2002–2013) at a WrestleMania.', atEvent('whc_old', /WrestleMania/i), titles.whc_old.src, 3);
  q('ic:mania', 'hard', 'events', 'Name someone who won the Intercontinental Championship at a WrestleMania.', atEvent('ic', /WrestleMania/i), titles.ic.src);
  q('women:mania', 'medium', 'events', "Name a woman who won a women's world title (Raw or SmackDown, 2016–) at a WrestleMania.", [...atEvent('women', /WrestleMania/i), ...atEvent('women_world', /WrestleMania/i)], [titles.women.src, titles.women_world.src], 3);
  q('wwe:summerslam', 'hard', 'events', 'Name someone who won the WWE Championship at SummerSlam.', atEvent('wwe', /SummerSlam/i), titles.wwe.src, 3);
  q('wwe:survivor', 'hard', 'events', 'Name someone who won the WWE Championship at Survivor Series.', atEvent('wwe', /Survivor Series/i), titles.wwe.src, 3);
  q('wwe:raw', 'medium', 'events', 'Name someone who won the WWE Championship on an episode of Raw.', atEvent('wwe', /^Raw/i), titles.wwe.src);
  q('ic:summerslam', 'hard', 'events', 'Name someone who won the Intercontinental Championship at SummerSlam.', atEvent('ic', /SummerSlam/i), titles.ic.src, 3);
  q('us:smackdown', 'hard', 'events', 'Name someone who won the United States Championship on an episode of SmackDown.', atEvent('us', /SmackDown/i), titles.us.src);
  q('whc:ple', 'medium', 'events', 'Name someone who has won the World Heavyweight Championship (2023–) at a premium live event.', titles.whc.reigns.filter((r) => !/^(Raw|SmackDown|NXT)/i.test(r.event)).map((r) => r.who), titles.whc.src, 3);

  // ── A few eras (only where the era really changes the answers) ──
  q('wwe:80s', 'hard', 'eras', 'Name someone who won the WWE Championship in the 1980s.', titles.wwe.reigns.filter((r) => r.year >= 1980 && r.year < 1990).map((r) => r.who), titles.wwe.src, 3);
  q('wwe:attitude', 'medium', 'eras', 'Name someone who won the WWE Championship during the Attitude Era (1997–2001).', titles.wwe.reigns.filter((r) => r.year >= 1997 && r.year <= 2001).map((r) => r.who), titles.wwe.src);
  q('wwe:2020s', 'easy', 'eras', 'Name someone who has won the WWE Championship in the 2020s.', titles.wwe.reigns.filter((r) => r.year >= 2020).map((r) => r.who), titles.wwe.src, 3);
  q('ic:80s', 'hard', 'eras', 'Name someone who held the Intercontinental Championship in the 1980s.', titles.ic.reigns.filter((r) => r.year >= 1980 && r.year < 1990).map((r) => r.who), titles.ic.src);
  q('us:2020s', 'easy', 'eras', 'Name someone who has won the United States Championship in the 2020s.', titles.us.reigns.filter((r) => r.year >= 2020).map((r) => r.who), titles.us.src);
  q('women_orig:attitude', 'hard', 'eras', "Name someone who held the Women's Championship between 1998 and 2005.", titles.women_orig.reigns.filter((r) => r.year >= 1998 && r.year <= 2005).map((r) => r.who), titles.women_orig.src);

  // ── Two titles ──
  const pairs = [
    ['wwe', 'ic', 'medium', 'both the WWE Championship and the Intercontinental Championship'],
    ['ic', 'us', 'medium', 'both the Intercontinental and United States Championships'],
    ['wwe', 'whc_old', 'medium', 'both the WWE Championship and the 2002–2013 World Heavyweight Championship'],
    ['nxt', 'wwe', 'medium', 'both the NXT Championship and the WWE Championship'],
    ['nxt', 'ic', 'hard', 'both the NXT Championship and the Intercontinental Championship'],
    ['nxt_na', 'us', 'hard', 'both the NXT North American and United States Championships'],
    ['nxt_women', 'women_world', 'medium', "both the NXT Women's Championship and the Women's World Championship"],
    ['divas', 'women_orig', 'hard', "both the Divas Championship and the original Women's Championship"],
    ['women', 'women_world', 'easy', "both of WWE's main women's titles (Raw and SmackDown, 2016–)"],
    ['hardcore', 'wwe', 'hard', 'both the Hardcore Championship and the WWE Championship'],
    ['european', 'ic', 'hard', 'both the European and Intercontinental Championships'],
    ['cruiser', 'us', 'hard', 'both the Cruiserweight and United States Championships'],
  ];
  for (const [a, b, d, what] of pairs) q(`${a}+${b}`, d, 'mixed', `Name someone who has held ${what}.`, both(holders(a), holders(b)), [titles[a].src, titles[b].src], 3);

  // ── More two- and three-title combinations ──
  q('wwe+ic+us', 'hard', 'mixed', 'Name someone who has held the WWE, Intercontinental AND United States Championships.', both(both(holders('wwe'), holders('ic')).reduce((s, x) => s.add(x), new Set()), holders('us')), [SRC.wwe_champ, SRC.ic, SRC.us], 3);
  q('nxt_women+women', 'medium', 'mixed', "Name someone who has held both the NXT Women's Championship and the WWE Women's Championship (2016 lineage).", both(holders('nxt_women'), holders('women')), [SRC.nxt_women, SRC.women], 3);
  q('divas+womentag', 'hard', 'mixed', "Name a former Divas Champion who later held the Women's Tag Team Championship.", both(holders('divas'), new Set(tags.women_tag.holders.map((h) => canon(h.who)))), [SRC.divas, SRC.women_tag], 3);
  q('wwe:rumble_event', 'hard', 'events', 'Name someone who won the WWE Championship at the Royal Rumble event.', atEvent('wwe', /Royal Rumble/i), titles.wwe.src, 3);
  q('women_orig:mania', 'hard', 'events', "Name someone who won the original Women's Championship at a WrestleMania.", atEvent('women_orig', /WrestleMania/i), titles.women_orig.src, 3);
  q('ic:raw', 'medium', 'events', 'Name someone who won the Intercontinental Championship on an episode of Raw.', atEvent('ic', /^Raw/i), titles.ic.src);
  q('nxt_women:2x', 'hard', 'nxt_women', "Name someone who held the NXT Women's Championship more than once.", [...times(titles.nxt_women)].filter(([, n]) => n >= 2).map(([w]) => w), titles.nxt_women.src, 3);
  q('european:2x', 'hard', 'european', 'Name someone who held the European Championship more than once.', [...times(titles.european)].filter(([, n]) => n >= 2).map(([w]) => w), titles.european.src, 3);
  q('cruiser:2x', 'hard', 'cruiser', 'Name someone who held the WWE Cruiserweight Championship more than once.', [...times(titles.cruiser)].filter(([, n]) => n >= 2).map(([w]) => w), titles.cruiser.src, 3);

  // ── Tag teams ──
  q('tag_world:teams', 'medium', 'tag', 'Name a TEAM that has held the World (Raw) Tag Team Championship.', tags.tag_world.teams, SRC.tag_world);
  q('tag_wwe:teams', 'medium', 'tag', 'Name a TEAM that has held the WWE (SmackDown) Tag Team Championship.', tags.tag_wwe.teams, SRC.tag_wwe);
  for (const [k, t] of Object.entries(tags)) q(`${k}:any`, k === 'women_tag' ? 'easy' : 'medium', 'tag', `Name a wrestler who has held the ${t.name}.`, t.holders.map((h) => h.who), t.src);
  q('tag:3x', 'hard', 'tag', 'Name a wrestler with three or more reigns as World (Raw) Tag Team Champion.', tags.tag_world.holders.filter((h) => h.reigns >= 3).map((h) => h.who), SRC.tag_world);
  q('tag:both', 'medium', 'tag', 'Name a wrestler who has held both the Raw and SmackDown tag team titles.', both(tagSet('tag_world'), tagSet('tag_wwe')), [SRC.tag_world, SRC.tag_wwe]);
  q('tag+wwe', 'hard', 'tag', 'Name a WWE Champion who has also held the World (Raw) Tag Team Championship.', both(tagSet('tag_world'), holders('wwe')), [SRC.tag_world, SRC.wwe_champ], 3);
  q('tag+ic', 'medium', 'tag', 'Name someone who has held the Intercontinental title and the SmackDown tag team titles.', both(tagSet('tag_wwe'), holders('ic')), [SRC.tag_wwe, SRC.ic]);
  q('womentag+women', 'medium', 'tag', "Name a Women's Tag Team Champion who has also held a women's world title (2016–).", both(tagSet('women_tag'), new Set([...holders('women'), ...holders('women_world')])), [SRC.women_tag, SRC.women, SRC.women_world]);

  // ── Royal Rumble ──
  const rAll = [...rumble.men, ...rumble.women];
  q('rumble:men', 'easy', 'rumble', "Name a men's Royal Rumble match winner.", rumble.men.map((r) => r.who), SRC.rumble);
  q('rumble:women', 'easy', 'rumble', "Name a women's Royal Rumble match winner.", rumble.women.map((r) => r.who), SRC.rumble);
  q('rumble:90s', 'hard', 'rumble', 'Name a Royal Rumble match winner from the 1990s.', rAll.filter((r) => r.year >= 1990 && r.year < 2000).map((r) => r.who), SRC.rumble);
  q('rumble:2x', 'hard', 'rumble', 'Name someone who has won the Royal Rumble match more than once.', [...rAll.reduce((m, r) => m.set(canon(r.who), (m.get(canon(r.who)) ?? 0) + 1), new Map())].filter(([, n]) => n > 1).map(([w]) => w), SRC.rumble, 3);
  q('rumble:late', 'medium', 'rumble', 'Name a Royal Rumble winner who entered at number 25 or later.', rAll.filter((r) => r.no >= 25).map((r) => r.who), SRC.rumble);
  q('rumble:early', 'hard', 'rumble', 'Name a Royal Rumble winner who entered in the first ten.', rAll.filter((r) => r.no && r.no <= 10).map((r) => r.who), SRC.rumble, 3);
  const rumbleAll = new Set(rAll.map((r) => canon(r.who)));
  q('rumble+wwe', 'medium', 'mixed', 'Name a Royal Rumble winner who has also held the WWE Championship.', both(rumbleAll, holders('wwe')), [SRC.rumble, SRC.wwe_champ]);
  q('rumble+whc_old', 'hard', 'mixed', 'Name a Royal Rumble winner who held the World Heavyweight Championship (2002–2013).', both(rumbleAll, holders('whc_old')), [SRC.rumble, SRC.whc_old], 3);

  // ── Money in the Bank ──
  const mitbAll = new Set(mitb.winners.map((r) => canon(r.who)));
  q('mitb:any', 'easy', 'mitb', 'Name a Money in the Bank ladder match winner.', mitb.winners.map((r) => r.who), SRC.mitb);
  q('mitb:women', 'easy', 'mitb', "Name a women's Money in the Bank ladder match winner.", mitb.winners.filter((r) => r.women).map((r) => r.who), SRC.mitb);
  q('mitb:2000s', 'hard', 'mitb', 'Name a Money in the Bank winner from the 2000s.', mitb.winners.filter((r) => r.year < 2010).map((r) => r.who), SRC.mitb);
  q('mitb:2020s', 'medium', 'mitb', 'Name a Money in the Bank winner from the 2020s.', mitb.winners.filter((r) => r.year >= 2020).map((r) => r.who), SRC.mitb);
  q('mitb:cashed', 'medium', 'mitb', 'Name someone who cashed in Money in the Bank and won the title.', mitb.cashed.filter((r) => r.won).map((r) => r.who), SRC.mitb);
  q('mitb:lost', 'hard', 'mitb', 'Name a Money in the Bank winner who cashed in and FAILED to win the title.', mitb.cashed.filter((r) => !r.won).map((r) => r.who), SRC.mitb, 3);
  q('mitb+rumble', 'hard', 'mixed', 'Name someone who has won both a Royal Rumble and a Money in the Bank ladder match.', both(mitbAll, rumbleAll), [SRC.mitb, SRC.rumble], 3);

  // ── Hall of Fame ──
  const hofInd = new Set(hof.filter((h) => h.kind === 'individual' || h.kind === 'member').map((h) => canon(h.who)));
  q('hof:any', 'easy', 'hof', 'Name a WWE Hall of Famer (wrestlers, not celebrities).', [...hofInd], SRC.hof);
  q('hof:groups', 'medium', 'hof', 'Name a tag team or group in the WWE Hall of Fame.', hof.filter((h) => h.kind === 'group').map((h) => h.who), SRC.hof);
  q('hof:legacy', 'hard', 'hof', "Name someone inducted into the WWE Hall of Fame's Legacy wing (the pioneers).", hof.filter((h) => h.kind === 'legacy').map((h) => h.who), SRC.hof);
  q('hof:celebrity', 'medium', 'hof', "Name a celebrity in the WWE Hall of Fame's Celebrity wing.", hof.filter((h) => h.kind === 'celebrity').map((h) => h.who), SRC.hof);
  q('hof:warrior', 'hard', 'hof', 'Name a recipient of the Warrior Award.', hof.filter((h) => h.kind === 'warrior').map((h) => h.who), SRC.hof, 3);
  for (const [from, to, d] of [[1993, 1996, 'hard'], [2004, 2009, 'hard'], [2010, 2015, 'medium'], [2016, 2019, 'medium'], [2020, 2030, 'medium']]) {
    q(`hof:${from}-${to}`, d, 'hof', `Name a WWE Hall of Fame inductee from the classes of ${from}–${to > 2025 ? 'today' : to}.`, hof.filter((h) => h.year >= from && h.year <= to && ['individual', 'group', 'member'].includes(h.kind)).map((h) => h.who), SRC.hof, 5);
  }
  q('hof+wwe', 'medium', 'mixed', 'Name a WWE Hall of Famer who held the WWE Championship.', both(hofInd, holders('wwe')), [SRC.hof, SRC.wwe_champ]);
  q('hof+ic', 'medium', 'mixed', 'Name a WWE Hall of Famer who held the Intercontinental Championship.', both(hofInd, holders('ic')), [SRC.hof, SRC.ic]);
  q('hof+rumble', 'hard', 'mixed', 'Name a WWE Hall of Famer who won a Royal Rumble match.', both(hofInd, rumbleAll), [SRC.hof, SRC.rumble]);
  q('hof+women', 'medium', 'mixed', "Name a WWE Hall of Famer who held the original Women's Championship.", both(hofInd, holders('women_orig')), [SRC.hof, SRC.women_orig], 3);
  q('hof+tag', 'hard', 'mixed', 'Name a WWE Hall of Famer who held the World (Raw) Tag Team Championship.', both(hofInd, tagSet('tag_world')), [SRC.hof, SRC.tag_world], 3);

  // ── WrestleMania main events and the André the Giant battle royal ──
  q('wm:main', 'easy', 'wrestlemania', 'Name someone who has wrestled in a WrestleMania main event.', mainEvents.map((m) => m.who), SRC.wm_main);
  q('wm:main80s90s', 'medium', 'wrestlemania', 'Name someone who main-evented a WrestleMania before 2000.', mainEvents.filter((m) => m.year < 2000).map((m) => m.who), SRC.wm_main);
  q('wm:main2010s', 'medium', 'wrestlemania', 'Name someone who main-evented a WrestleMania in the 2010s.', mainEvents.filter((m) => m.year >= 2010 && m.year < 2020).map((m) => m.who), SRC.wm_main);
  q('wm:main2020s', 'easy', 'wrestlemania', 'Name someone who has main-evented a WrestleMania in the 2020s.', mainEvents.filter((m) => m.year >= 2020).map((m) => m.who), SRC.wm_main);
  q('wm:main+hof', 'medium', 'mixed', 'Name a WrestleMania main-eventer who is in the WWE Hall of Fame.', both(new Set(mainEvents.map((m) => canon(m.who))), hofInd), [SRC.wm_main, SRC.hof]);
  q('andre', 'hard', 'wrestlemania', 'Name a winner of the André the Giant Memorial Battle Royal.', andre, SRC.andre, 5);

  // ── Wider questions (Dec 2026): every question needs 8+ answers, most well over 12 ──
  const span = (k, a, b) => titles[k].reigns.filter((r) => r.year >= a && r.year <= b).map((r) => r.who);
  const anyOf = (...sets) => new Set(sets.flatMap((x) => [...x]));
  const timesAcross = (...ks) => { const m = new Map(); for (const k of ks) for (const r of titles[k].reigns) m.set(canon(r.who), (m.get(canon(r.who)) ?? 0) + 1); return m; };
  const worldMen = anyOf(holders('wwe'), holders('whc'), holders('whc_old'));
  const womenNow = anyOf(holders('women'), holders('women_world'));
  const mainEventers = new Set(mainEvents.map((m) => canon(m.who)));
  const NOW = 2100;
  // easy
  q('whc:any', 'easy', 'whc', 'Name anyone who has held a World Heavyweight Championship (the 2002–2013 title or the current one, from 2023).', [...holders('whc'), ...holders('whc_old')], [SRC.whc, SRC.whc_old]);
  q('world:any', 'easy', 'wwe', 'Name anyone who has held the WWE Championship or a World Heavyweight Championship.', [...worldMen], [SRC.wwe_champ, SRC.whc, SRC.whc_old]);
  q('wwe:2x', 'easy', 'wwe', 'Name someone who has held the WWE Championship more than once.', [...times(titles.wwe)].filter(([, n]) => n >= 2).map(([w]) => w), SRC.wwe_champ);
  q('wwe:2010s', 'easy', 'eras', 'Name someone who won the WWE Championship in the 2010s.', span('wwe', 2010, 2019), SRC.wwe_champ);
  q('wwe:2000s', 'easy', 'eras', 'Name someone who won the WWE Championship in the 2000s.', span('wwe', 2000, 2009), SRC.wwe_champ);
  q('ic:2010s', 'easy', 'eras', 'Name someone who won the Intercontinental Championship in the 2010s.', span('ic', 2010, 2019), SRC.ic);
  q('ic:2020s', 'easy', 'eras', 'Name someone who has won the Intercontinental Championship in the 2020s.', span('ic', 2020, NOW), SRC.ic);
  q('us:2010s', 'easy', 'eras', 'Name someone who won the United States Championship in the 2010s.', span('us', 2010, 2019), SRC.us);
  q('midcard:any', 'easy', 'ic', 'Name someone who has held the Intercontinental or United States Championship.', [...holders('ic'), ...holders('us')], [SRC.ic, SRC.us]);
  q('women_now:any', 'easy', 'women', "Name someone who has held one of WWE's main women's titles since 2016 (Raw or SmackDown).", [...womenNow], [SRC.women, SRC.women_world]);
  q('women_now:2020s', 'easy', 'eras', "Name a woman who won one of WWE's main women's titles (Raw or SmackDown) in the 2020s.", [...span('women', 2020, NOW), ...span('women_world', 2020, NOW)], [SRC.women, SRC.women_world]);
  q('women_now:2x', 'easy', 'women', "Name someone who has won WWE's main women's titles (Raw or SmackDown, 2016–) two or more times in total.", [...timesAcross('women', 'women_world')].filter(([, n]) => n >= 2).map(([w]) => w), [SRC.women, SRC.women_world]);
  q('rumble:since2000', 'easy', 'rumble', "Name a Royal Rumble match winner (men's or women's) from 2000 onwards.", rAll.filter((r) => r.year >= 2000).map((r) => r.who), SRC.rumble);
  q('mitb:men', 'easy', 'mitb', "Name a men's Money in the Bank ladder match winner.", mitb.winners.filter((r) => !r.women).map((r) => r.who), SRC.mitb);
  q('mitb:2010s', 'easy', 'mitb', 'Name a Money in the Bank winner from the 2010s.', mitb.winners.filter((r) => r.year >= 2010 && r.year < 2020).map((r) => r.who), SRC.mitb);
  q('tag:any', 'easy', 'tag', "Name a wrestler who has held the Raw or SmackDown men's tag team titles.", [...tagSet('tag_world'), ...tagSet('tag_wwe')], [SRC.tag_world, SRC.tag_wwe]);
  // medium
  q('world:mania', 'medium', 'events', 'Name someone who won the WWE Championship or a World Heavyweight Championship at a WrestleMania.', [...atEvent('wwe', /WrestleMania/i), ...atEvent('whc', /WrestleMania/i), ...atEvent('whc_old', /WrestleMania/i)], [SRC.wwe_champ, SRC.whc, SRC.whc_old]);
  q('women_all:mania', 'medium', 'events', "Name a woman who won a women's championship (any era: Women's, Divas, Raw or SmackDown) at a WrestleMania.", ['women', 'women_world', 'women_orig', 'divas'].flatMap((k) => atEvent(k, /WrestleMania/i)), [SRC.women, SRC.women_world, SRC.women_orig, SRC.divas]);
  q('nxt+main', 'medium', 'mixed', 'Name an NXT Champion who also held the WWE, World Heavyweight, Intercontinental or United States title.', both(holders('nxt'), anyOf(worldMen, holders('ic'), holders('us'))), [SRC.nxt, SRC.wwe_champ, SRC.whc, SRC.whc_old, SRC.ic, SRC.us]);
  q('nxt_women+main', 'medium', 'mixed', "Name an NXT Women's Champion who also held one of WWE's main women's titles (Raw or SmackDown, 2016–).", both(holders('nxt_women'), womenNow), [SRC.nxt_women, SRC.women, SRC.women_world]);
  q('women_now:3x', 'medium', 'women', "Name someone who has won WWE's main women's titles (Raw or SmackDown, 2016–) three or more times in total.", [...timesAcross('women', 'women_world')].filter(([, n]) => n >= 3).map(([w]) => w), [SRC.women, SRC.women_world]);
  q('ic:90s', 'medium', 'eras', 'Name someone who won the Intercontinental Championship in the 1990s.', span('ic', 1990, 1999), SRC.ic);
  q('ic:2000s', 'medium', 'eras', 'Name someone who won the Intercontinental Championship in the 2000s.', span('ic', 2000, 2009), SRC.ic);
  q('us:2000s', 'medium', 'eras', 'Name someone who won the United States Championship in the 2000s.', span('us', 2000, 2009), SRC.us);
  q('women_orig:2000s', 'medium', 'eras', "Name someone who won the original Women's Championship between 2000 and 2010.", span('women_orig', 2000, 2010), SRC.women_orig);
  q('nxt:2020s', 'medium', 'nxt', 'Name someone who has won the NXT Championship in the 2020s.', span('nxt', 2020, NOW), SRC.nxt);
  q('nxt_women:2020s', 'medium', 'nxt_women', "Name someone who has won the NXT Women's Championship in the 2020s.", span('nxt_women', 2020, NOW), SRC.nxt_women);
  q('rumble:2010s', 'medium', 'rumble', "Name a Royal Rumble match winner (men's or women's) from the 2010s.", rAll.filter((r) => r.year >= 2010 && r.year < 2020).map((r) => r.who), SRC.rumble);
  q('wm:main2000s', 'medium', 'wrestlemania', 'Name someone who main-evented a WrestleMania in the 2000s.', mainEvents.filter((m) => m.year >= 2000 && m.year < 2010).map((m) => m.who), SRC.wm_main);
  q('mitb+world', 'medium', 'mixed', 'Name a Money in the Bank winner who has held the WWE Championship or a World Heavyweight Championship.', both(mitbAll, worldMen), [SRC.mitb, SRC.wwe_champ, SRC.whc, SRC.whc_old]);
  q('rumble+wm', 'medium', 'mixed', 'Name a Royal Rumble winner who has main-evented a WrestleMania.', both(rumbleAll, mainEventers), [SRC.rumble, SRC.wm_main]);
  q('hof+world', 'medium', 'mixed', 'Name a WWE Hall of Famer who held the WWE Championship or a World Heavyweight Championship.', both(hofInd, worldMen), [SRC.hof, SRC.wwe_champ, SRC.whc, SRC.whc_old]);
  // hard
  q('wwe:pre90', 'hard', 'eras', 'Name someone who won the WWE Championship before 1990.', span('wwe', 1900, 1989), SRC.wwe_champ);
  q('rumble:pre2000', 'hard', 'rumble', 'Name a Royal Rumble match winner from before 2000.', rAll.filter((r) => r.year < 2000).map((r) => r.who), SRC.rumble);
  q('mitb:pre2015', 'hard', 'mitb', 'Name a Money in the Bank winner from before 2015.', mitb.winners.filter((r) => r.year < 2015).map((r) => r.who), SRC.mitb);
  q('us:wcw', 'hard', 'eras', 'Name someone who won the United States Championship in its WCW years (1991–2001).', span('us', 1991, 2001), SRC.us);
  q('us:pre91', 'hard', 'eras', 'Name someone who won the United States Championship before 1991 (its NWA days).', span('us', 1900, 1990), SRC.us);
  q('women_orig:pre90', 'hard', 'eras', "Name someone who won the original Women's Championship before 1990.", span('women_orig', 1900, 1989), SRC.women_orig);
  q('us:250', 'hard', 'us', 'Name someone who has held the United States Championship for a combined 250 days or more.', daysAtLeast('us', 250), SRC.us);
  q('nxt:200', 'hard', 'nxt', 'Name someone who held the NXT Championship for a combined 200 days or more.', daysAtLeast('nxt', 200), SRC.nxt);
  q('hardcore:5x', 'hard', 'hardcore', 'Name someone who held the Hardcore Championship five or more times.', [...times(titles.hardcore)].filter(([, n]) => n >= 5).map(([w]) => w), SRC.hardcore);
  for (const k of ['us', 'women_orig', 'whc_old', 'nxt_women']) q(`${k}:once`, 'hard', k, `Name someone who held the ${titles[k].name} exactly once.`, [...times(titles[k])].filter(([, n]) => n === 1).map(([w]) => w), titles[k].src);
  q('hof+us', 'hard', 'mixed', 'Name a WWE Hall of Famer who held the United States Championship.', both(hofInd, holders('us')), [SRC.hof, SRC.us]);
  q('hof+tag_wwe', 'hard', 'mixed', 'Name a WWE Hall of Famer who held the WWE (SmackDown) Tag Team Championship.', both(hofInd, tagSet('tag_wwe')), [SRC.hof, SRC.tag_wwe]);
  q('mitb+wm', 'hard', 'mixed', 'Name a Money in the Bank winner who has main-evented a WrestleMania.', both(mitbAll, mainEventers), [SRC.mitb, SRC.wm_main]);
  q('hardcore+ic', 'hard', 'mixed', 'Name someone who has held both the Hardcore and Intercontinental Championships.', both(holders('hardcore'), holders('ic')), [SRC.hardcore, SRC.ic]);
  q('tag_wwe:3x', 'hard', 'tag', 'Name a wrestler with three or more reigns as WWE (SmackDown) Tag Team Champion.', tags.tag_wwe.holders.filter((h) => h.reigns >= 3).map((h) => h.who), SRC.tag_wwe);
  q('women_tag:2x', 'hard', 'tag', "Name a wrestler with two or more reigns as WWE Women's Tag Team Champion.", tags.women_tag.holders.filter((h) => h.reigns >= 2).map((h) => h.who), SRC.women_tag);
  q('wm:main+never_world', 'hard', 'wrestlemania', 'Name a WrestleMania main-eventer who never held the WWE Championship or a World Heavyweight Championship.', [...mainEventers].filter((w) => !worldMen.has(w)), [SRC.wm_main, SRC.wwe_champ, SRC.whc, SRC.whc_old]);

  // ---- output ---------------------------------------------------------------------------------------
  const used = new Set(qs.flatMap((x) => x.answers));
  // Plain-ASCII output: anything else (é ’ –) is written as a Unicode escape, so pasting the file into
  // the SQL Editor from any editor can never garble names (Bálor → BÃ¡lor).
  const sq = (v) => {
    const s = String(v).replace(/'/g, "''");
    if (!/[^\x00-\x7f]/.test(s)) return `'${s}'`;
    return `U&'${s.replace(/\\/g, '\\\\').replace(/[^\x00-\x7f]/gu, (ch) => { const cp = ch.codePointAt(0); return cp > 0xffff ? `\\+${cp.toString(16).padStart(6, '0')}` : `\\${cp.toString(16).padStart(4, '0')}`; })}'`;
  };
  const lines = [
    '-- DEEP CUT question bank. Generated by scripts/deepcut/build.mjs from Wikipedia - do not edit by hand.',
    `-- Built ${new Date().toISOString().slice(0, 10)}: ${people.size} people, ${qs.length} questions. Safe to run again (it updates in place).`,
    'begin;',
  ];
  const ppl = [...people.values()].sort((a, b) => a.key.localeCompare(b.key));
  for (let i = 0; i < ppl.length; i += 200) {
    lines.push('insert into public.deepcut_people (id, name, aliases, fame) values');
    lines.push(ppl.slice(i, i + 200).map((p) => `(${sq(p.key)}, ${sq(p.name)}, array[${[...p.aliases].map(sq).join(',')}], ${p.fame})`).join(',\n'));
    lines.push('on conflict (id) do update set name = excluded.name, aliases = excluded.aliases, fame = excluded.fame;');
  }
  lines.push('update public.deepcut_questions set active = false;');
  for (const x of qs) {
    lines.push(`insert into public.deepcut_questions (key, difficulty, category, prompt, answers, source_urls, active) values (${sq(x.key)}, ${sq(x.difficulty)}, ${sq(x.category)}, ${sq(x.prompt)}, array[${x.answers.map(sq).join(',')}], array[${x.source_url.map(sq).join(',')}], true)
  on conflict (key) do update set difficulty = excluded.difficulty, category = excluded.category, prompt = excluded.prompt, answers = excluded.answers, source_urls = excluded.source_urls, active = true;`);
  }
  lines.push('commit;', '');
  // Safety: a page that failed to download or changed shape must never shrink the live bank. (Each
  // table read already stops the build if its columns moved; this catches anything quieter.)
  const MIN_QUESTIONS = 100, MIN_PEOPLE = 500;
  if (qs.length < MIN_QUESTIONS || people.size < MIN_PEOPLE) throw new Error(`Refusing to write the bank: ${qs.length} questions (need ${MIN_QUESTIONS}), ${people.size} people (need ${MIN_PEOPLE}).`);
  const by = qs.reduce((m, x) => ((m[x.difficulty] = (m[x.difficulty] ?? 0) + 1), m), {});
  const report = qs.map((x) => ({ key: x.key, difficulty: x.difficulty, n: x.answers.length, prompt: x.prompt, names: x.answers.map((a) => people.get(a).name) }));
  return { sql: lines.join('\n'), people: people.size, used: used.size, questions: qs.length, by, report };
}

