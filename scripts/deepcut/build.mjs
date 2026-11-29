#!/usr/bin/env node
/**
 * DEEP CUT question bank builder.
 *   node scripts/deepcut/build.mjs <folder of Wikipedia HTML from fetch.sh>
 * Reads the champion lists, Royal Rumble, Money in the Bank and Hall of Fame tables and writes
 * supabase/deepcut_bank.sql (people + "name one…" questions, every answer traced to a page).
 * Nothing is typed in by hand: if a table changes shape the builder fails instead of guessing.
 */
import fs from 'fs';
import path from 'path';
import { tables, col } from './wikitable.mjs';

const dir = process.argv[2];
if (!dir) { console.error('usage: build.mjs <html dir>'); process.exit(1); }
const read = (f) => fs.readFileSync(path.join(dir, f + '.html'), 'utf8');
const WIKI = 'https://en.wikipedia.org/wiki/';
const SRC = {
  wwe_champ: 'List_of_WWE_Champions', whc: 'List_of_World_Heavyweight_Champions_(WWE)', ic: 'List_of_WWE_Intercontinental_Champions',
  us: 'List_of_WWE_United_States_Champions', women: "List_of_WWE_Women%27s_Champions", rumble: 'Royal_Rumble_match',
  mitb: 'List_of_Money_in_the_Bank_ladder_matches', hof: 'WWE_Hall_of_Fame',
};

export const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
const clean = (page) => page.replace(/\s*\((?:professional )?(?:wrestler|wrestling|wrestlers|tag team|stable|entertainer|actor|announcer|commentator|referee|manager|American football|basketball|boxer|musician|singer|rapper)[^)]*\)$/i, '').trim();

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
  return { reigns: out, combined: !!combined };
}
const times = (t) => t.reigns.reduce((m, r) => m.set(canon(r.who), (m.get(canon(r.who)) ?? 0) + 1), new Map());
const titles = {
  wwe: { ...reigns('wwe_champ', 'WWE Championship'), name: 'WWE Championship', src: SRC.wwe_champ },
  whc: { ...reigns('whc', 'World Heavyweight Championship'), name: 'World Heavyweight Championship (2023–)', src: SRC.whc },
  ic: { ...reigns('ic', 'Intercontinental Championship'), name: 'Intercontinental Championship', src: SRC.ic },
  us: { ...reigns('us', 'United States Championship'), name: 'United States Championship', src: SRC.us },
  women: { ...reigns('women', "Women's Championship"), name: "WWE Women's Championship (2016–)", src: SRC.women },
};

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
    if (y && m) rumble.men.push({ who: m, year: y });
    if (y && w && r[wi + 2] !== r[wi]) rumble.women.push({ who: w, year: y });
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
    if (who) hof.push({ who, year: y, kind: /^Individual/i.test(kind) ? 'individual' : 'other' });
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
const canon = (k) => find(k);

// ---- questions ----------------------------------------------------------------------------------
const qs = [];
const uniq = (a) => [...new Set(a)];
function q(key, difficulty, category, prompt, answers, src, min = 4) {
  answers = uniq(answers.filter(Boolean).map(canon));
  if (answers.length < min) return;
  qs.push({ key, difficulty, category, prompt, answers, source_url: uniq([src].flat()).map((s) => WIKI + s) });
}
const decades = [1960, 1970, 1980, 1990, 2000, 2010, 2020];
const dec = (d) => (d < 2000 ? `the ${String(d).slice(2)}s` : `the ${d}s`);

for (const [k, t] of Object.entries(titles)) {
  const all = t.reigns.map((r) => r.who);
  q(`${k}:any`, 'easy', k, `Name anyone who has held the ${t.name}.`, all, t.src);
  for (const d of decades) {
    const ans = t.reigns.filter((r) => r.year >= d && r.year < d + 10).map((r) => r.who);
    const diff = d >= 2010 ? 'easy' : d >= 1990 ? 'medium' : 'hard';
    q(`${k}:${d}s`, diff, k, `Name someone who won the ${t.name} in ${dec(d)}.`, ans, t.src, 5);
  }
  q(`${k}:3x`, 'medium', k, `Name someone who has held the ${t.name} three or more times.`, [...times(t)].filter(([, n]) => n >= 3).map(([w]) => w), t.src);
  q(`${k}:once`, 'hard', k, `Name someone who held the ${t.name} exactly once.`, [...times(t)].filter(([, n]) => n === 1).map(([w]) => w), t.src, 6);
  q(`${k}:mania`, k === 'wwe' ? 'medium' : 'hard', k, `Name someone who won the ${t.name} at a WrestleMania.`, t.reigns.filter((r) => /WrestleMania/i.test(r.event)).map((r) => r.who), t.src);
  q(`${k}:summerslam`, 'hard', k, `Name someone who won the ${t.name} at SummerSlam.`, t.reigns.filter((r) => /SummerSlam/i.test(r.event)).map((r) => r.who), t.src);
}
const holders = (k) => new Set(titles[k].reigns.map((r) => canon(r.who)));
const both = (a, b) => [...a].filter((x) => b.has(x));
q('ic+us', 'medium', 'mixed', 'Name someone who has held both the Intercontinental and United States Championships.', both(holders('ic'), holders('us')), [SRC.ic, SRC.us]);
q('wwe+ic', 'medium', 'mixed', 'Name someone who has held both the WWE Championship and the Intercontinental Championship.', both(holders('wwe'), holders('ic')), [SRC.wwe_champ, SRC.ic]);
const rumbleAll = new Set([...rumble.men, ...rumble.women].map((r) => canon(r.who)));
const mitbAll = new Set(mitb.winners.map((r) => canon(r.who)));
const hofInd = new Set(hof.filter((h) => h.kind === 'individual' || h.kind === 'member').map((h) => canon(h.who)));
q('rumble+wwe', 'medium', 'mixed', 'Name a Royal Rumble winner who has also held the WWE Championship.', both(rumbleAll, holders('wwe')), [SRC.rumble, SRC.wwe_champ]);
q('hof+ic', 'medium', 'mixed', 'Name a WWE Hall of Famer who held the Intercontinental Championship.', both(hofInd, holders('ic')), [SRC.hof, SRC.ic]);
q('hof+rumble', 'hard', 'mixed', 'Name a WWE Hall of Famer who won a Royal Rumble match.', both(hofInd, rumbleAll), [SRC.hof, SRC.rumble]);
q('mitb+rumble', 'hard', 'mixed', 'Name someone who has won both a Royal Rumble and a Money in the Bank ladder match.', both(mitbAll, rumbleAll), [SRC.mitb, SRC.rumble]);

q('rumble:men', 'easy', 'rumble', "Name a men's Royal Rumble match winner.", rumble.men.map((r) => r.who), SRC.rumble);
q('rumble:women', 'easy', 'rumble', "Name a women's Royal Rumble match winner.", rumble.women.map((r) => r.who), SRC.rumble);
for (const d of [1980, 1990, 2000, 2010, 2020]) {
  const ans = [...rumble.men, ...rumble.women].filter((r) => r.year >= d && r.year < d + 10).map((r) => r.who);
  q(`rumble:${d}s`, d >= 2010 ? 'easy' : 'hard', 'rumble', `Name a Royal Rumble match winner from ${dec(d)}.`, ans, SRC.rumble);
}
const multi = [...rumble.men, ...rumble.women].reduce((m, r) => m.set(canon(r.who), (m.get(canon(r.who)) ?? 0) + 1), new Map());
q('rumble:2x', 'hard', 'rumble', 'Name someone who has won the Royal Rumble match more than once.', [...multi].filter(([, n]) => n > 1).map(([w]) => w), SRC.rumble);

q('mitb:any', 'easy', 'mitb', 'Name a Money in the Bank ladder match winner.', mitb.winners.map((r) => r.who), SRC.mitb);
q('mitb:women', 'easy', 'mitb', "Name a women's Money in the Bank ladder match winner.", mitb.winners.filter((r) => r.women).map((r) => r.who), SRC.mitb);
q('mitb:2000s', 'hard', 'mitb', 'Name a Money in the Bank ladder match winner from the 2000s.', mitb.winners.filter((r) => r.year < 2010).map((r) => r.who), SRC.mitb);
q('mitb:cashed', 'medium', 'mitb', 'Name someone who cashed in Money in the Bank and won the title.', mitb.cashed.filter((r) => r.won).map((r) => r.who), SRC.mitb);
q('mitb:lost', 'hard', 'mitb', 'Name a Money in the Bank winner who cashed in and FAILED to win the title.', mitb.cashed.filter((r) => !r.won).map((r) => r.who), SRC.mitb, 3);

q('hof:any', 'easy', 'hof', 'Name a WWE Hall of Famer (wrestlers, not celebrities).', [...hofInd], SRC.hof);
q('hof:groups', 'medium', 'hof', 'Name a tag team or group in the WWE Hall of Fame.', hof.filter((h) => h.kind === 'group').map((h) => h.who), SRC.hof);
for (const y of uniq(hof.map((h) => h.year))) {
  const ans = hof.filter((h) => h.year === y && h.kind !== 'other').map((h) => h.who); // groups and their members both count
  q(`hof:${y}`, y >= 2015 ? 'medium' : 'hard', 'hof', `Name a member of the WWE Hall of Fame class of ${y}.`, ans, SRC.hof, 5);
}

// ---- output ---------------------------------------------------------------------------------------
const used = new Set(qs.flatMap((x) => x.answers));
const sq = (s) => `'${String(s).replace(/'/g, "''")}'`;
const lines = [
  '-- DEEP CUT question bank. Generated by scripts/deepcut/build.mjs from Wikipedia — do not edit by hand.',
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
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '../../supabase/deepcut_bank.sql');
fs.writeFileSync(out, lines.join('\n'));
const by = qs.reduce((m, x) => ((m[x.difficulty] = (m[x.difficulty] ?? 0) + 1), m), {});
console.log(`people ${people.size} (used ${used.size}), questions ${qs.length}`, by);
if (process.env.DEBUG) for (const x of qs) console.log(x.difficulty.padEnd(6), String(x.answers.length).padStart(3), x.prompt, '→', x.answers.slice(0, 6).map((a) => people.get(a).name).join(', '));
