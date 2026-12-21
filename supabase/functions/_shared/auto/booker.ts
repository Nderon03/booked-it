/**
 * Booker mode: long-range calls made weeks before a premium live event, worth about three times a
 * normal pick (plus the early-call bonus of up to ×1.5 for picking early).
 *
 * For each upcoming PLE the autopilot makes one "Booker" card (a futures show) that locks when the
 * PLE starts. Its questions come from what the app already knows:
 *  - who holds each main title once the PLE is over (from the storyline table of champions),
 *  - who wins each Royal Rumble (on the Rumble only),
 *  - whether the Money in the Bank holder cashes in by the end of the PLE.
 * It settles itself once the PLE's results are in. All pure functions here; the database work is
 * in the autopilot.
 */
import { slug } from '../game/templates.ts';
import type { Side } from '../game/types.ts';

export const BOOKER_PREFIX = 'booker-';
export const BOOKER_SOURCE = 'source:booked-it';
/** Make the Booker card this many days before the PLE at the earliest… */
export const BOOKER_LEAD_DAYS = 60;
/** …and not once it's this close (too late for long-range calls). */
export const BOOKER_MIN_DAYS = 2;

const SOMEONE_ELSE = 'Someone else';
const MAX_TITLES = 6;
/** Lists hold the whole roster (the app's name picker has a search box), with a sane upper limit. */
const MAX_TITLE_NAMES = 80;
const MAX_RUMBLE_NAMES = 80;
/**
 * Rarer calls are worth more: names are priced by where they sit in the roster ranking (recent
 * matches, titles, star power). Favourite / contender / long shot, and "Someone else" (anyone not
 * on the list at all) is the rarest. On top of this the normal scoring still pays extra for a
 * correct pick few people made.
 */
export const POINTS = {
  holder: 20, challenger: 35, outsider: 55,
  rumbleFavourite: 25, rumble: 40, rumbleLongShot: 60,
  someoneElse: 75, cashYes: 35, cashNo: 15, cashNoPenalty: 10,
};
/** How many names count as favourites / contenders (by roster rank). */
const RUMBLE_FAVOURITES = 8;
const RUMBLE_CONTENDERS = 20;
const TITLE_CONTENDERS = 5;

export interface StoryRow { kind: 'champion' | 'mitb'; title: string; holder: string; since: string | null; active: boolean; updated_at?: string | null }
export interface RecentMatch { title_name: string | null; name: string | null; sides: Side[]; starts_at: string }
export interface BookerOption { key: string; label: string; points: number; lockPenalty: number; isCatchAll: boolean }
export interface BookerQuestion { key: string; kind: 'futures_winner' | 'futures_yes_no'; prompt: string; options: BookerOption[] }

const norm = (s: string) => slug(s);
const titleKey = (t: string) => norm(t).replace(/-?(championship|title|titles)$/, '');
export const sameTitle = (a: string, b: string) => titleKey(a) === titleKey(b);
const isWomens = (t: string | null | undefined) => /women/i.test(t ?? '');
const looksLikeTeam = (n: string) => /^(the|los|las|team)\s/i.test(n.trim());

/** The main roster's singles titles, biggest first. Tag, NXT and other brands are left out. */
const TITLE_ORDER = [/^undisputed-wwe/, /^world-heavyweight/, /^women-s-world/, /^wwe-women-s-championship$/, /^intercontinental/, /^united-states/];

export function bookerTitles(story: StoryRow[]): { title: string; holder: string }[] {
  const champs = story.filter((r) => r.kind === 'champion' && r.active && !/\b(nxt|tag|evolve|speed|aaa)\b/i.test(r.title));
  const out: { title: string; holder: string }[] = [];
  for (const re of TITLE_ORDER) {
    const rows = champs.filter((r) => re.test(norm(r.title))).sort((a, b) => (b.since ?? '').localeCompare(a.since ?? ''));
    if (rows.length && !out.some((o) => sameTitle(o.title, rows[0].title))) out.push({ title: rows[0].title, holder: rows[0].holder });
    if (out.length >= MAX_TITLES) break;
  }
  return out;
}

/** Recent singles wrestlers, split into men and women (teams and unknowns left out). */
export function rosterByGender(matches: RecentMatch[], story: StoryRow[], seeds: { men: string[]; women: string[] } = STAR_SEEDS) {
  const women = new Set(seeds.women.map(norm));
  const men = new Set(seeds.men.map(norm));
  const teams = new Set<string>();
  const label = new Map<string, string>();
  const count = new Map<string, number>();
  const last = new Map<string, string>();
  for (const r of story.filter((x) => x.kind === 'champion' && x.active && !/\btag\b/i.test(x.title))) {
    for (const n of r.holder.split(/\s+&\s+/)) (isWomens(r.title) ? women : men).add(norm(n));
  }
  for (const m of matches) {
    const names = m.sides.flatMap((s) => s.names);
    const tag = m.sides.some((s) => s.names.length >= 2);
    const nxt = /\bnxt\b/i.test(m.title_name ?? '');
    for (const s of m.sides) if (tag && s.names.length === 1) teams.add(norm(s.names[0]));
    for (const n of names) {
      const k = norm(n);
      if (!label.has(k)) label.set(k, n);
      // a singles match says more about someone's standing than a tag match; NXT title matches say little
      count.set(k, (count.get(k) ?? 0) + (nxt ? 0 : tag ? 1 : 2));
      if ((last.get(k) ?? '') < m.starts_at) last.set(k, m.starts_at);
    }
    if (m.title_name && !/\btag\b/i.test(m.title_name)) for (const n of names) (isWomens(m.title_name) ? women : men).add(norm(n));
    else if (isWomens(m.title_name) || isWomens(m.name)) for (const n of names) women.add(norm(n));
  }
  // everyone in a match is the same as the others in it (mixed matches are skipped)
  for (let i = 0; i < 4; i++) {
    for (const m of matches) {
      if (/mixed/i.test(m.name ?? '')) continue;
      const ks = m.sides.flatMap((s) => s.names).map(norm);
      const w = ks.some((k) => women.has(k));
      const mn = ks.some((k) => men.has(k));
      if (w && !mn) ks.forEach((k) => women.add(k));
      else if (mn && !w) ks.forEach((k) => men.add(k));
    }
  }
  // stars, main-title holders and the briefcase holder go to the top of the list
  const boost = new Map<string, number>();
  const add = (n: string, by: number) => boost.set(norm(n), (boost.get(norm(n)) ?? 0) + by);
  [...seeds.men, ...seeds.women].forEach((n) => add(n, 4));
  bookerTitles(story).forEach((t) => add(t.holder, 3));
  story.filter((r) => r.kind === 'mitb' && r.active).forEach((r) => add(r.holder, 3));
  for (const [k, b] of boost) count.set(k, (count.get(k) ?? 0) + b);
  // the known roster counts even if they haven't wrestled in the matches the app has seen
  for (const n of seeds.men) if (!label.has(norm(n))) { label.set(norm(n), n); men.add(norm(n)); }
  for (const n of seeds.women) if (!label.has(norm(n))) { label.set(norm(n), n); women.add(norm(n)); }
  const people = [...label.keys()].filter((k) => !teams.has(k) && !looksLikeTeam(label.get(k)!));
  const rank = (ks: string[]) => ks.sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0) || (last.get(b) ?? '').localeCompare(last.get(a) ?? '')).map((k) => label.get(k)!);
  return {
    men: rank(people.filter((k) => men.has(k) && !women.has(k))),
    women: rank(people.filter((k) => women.has(k) && !men.has(k))),
  };
}

const uniq = (names: string[]) => {
  const seen = new Set<string>();
  return names.filter((n) => {
    const k = norm(n);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};
const opt = (label: string, points: number, extra: Partial<BookerOption> = {}): BookerOption => ({ key: norm(label), label, points, lockPenalty: 0, isCatchAll: false, ...extra });
const someoneElse = () => opt(SOMEONE_ELSE, POINTS.someoneElse, { key: 'someone-else', isCatchAll: true });

export interface BookerInput {
  target: { title: string };
  story: StoryRow[];
  recent: RecentMatch[];
  /** the PLE's own Royal Rumble matches (Rumble only) */
  rumbles: { key: string; name: string | null; sides: Side[] }[];
}

const rankIn = (list: string[], name: string) => {
  const i = list.findIndex((n) => norm(n) === norm(name));
  return i < 0 ? Infinity : i;
};
const rumblePoints = (rank: number) => (rank < RUMBLE_FAVOURITES ? POINTS.rumbleFavourite : rank < RUMBLE_CONTENDERS ? POINTS.rumble : POINTS.rumbleLongShot);

export function bookerQuestions({ target, story, recent, rumbles }: BookerInput): BookerQuestion[] {
  const roster = rosterByGender(recent, story);
  const qs: BookerQuestion[] = [];
  for (const r of rumbles) {
    const womens = isWomens(r.name) || /^women/.test(r.key);
    const declared = r.sides.flatMap((s) => s.names);
    const names = uniq([...declared, ...(womens ? roster.women : roster.men)]).slice(0, Math.max(MAX_RUMBLE_NAMES, declared.length));
    if (names.length < 2) continue;
    qs.push({ key: `booker:rumble:${r.key}`, kind: 'futures_winner', prompt: `Who wins the ${r.name ?? (womens ? "Women's Royal Rumble" : "Men's Royal Rumble")}?`, options: [...names.map((n) => opt(n, rumblePoints(rankIn(womens ? roster.women : roster.men, n)))), someoneElse()] });
  }
  const titles = bookerTitles(story);
  for (const t of titles) {
    // other champions only count as contenders if they've actually been in this title's picture
    const otherChamps = new Set(titles.filter((o) => o !== t).map((o) => norm(o.holder)));
    const holderNames = t.holder.split(/\s+&\s+/).map(norm);
    const inTitle = recent.filter((m) => m.title_name && sameTitle(m.title_name, t.title)).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    const facedHolder = recent.filter((m) => m.sides.some((s) => s.names.some((n) => holderNames.includes(norm(n))))).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    // singles matches only: a tag match's sides are teams, not title contenders
    const challengers = [...inTitle, ...facedHolder].filter((m) => m.sides.every((s) => s.names.length === 1)).flatMap((m) => m.sides.map((s) => s.names[0]));
    const all = isWomens(t.title) ? roster.women : roster.men;
    // everyone on the roster; other champions go last
    const pool = [...all.filter((n) => !otherChamps.has(norm(n))), ...all.filter((n) => otherChamps.has(norm(n)))];
    const names = uniq([t.holder, ...challengers, ...pool]).filter((n) => !looksLikeTeam(n)).slice(0, MAX_TITLE_NAMES);
    qs.push({
      key: `booker:holder:${titleKey(t.title)}`,
      kind: 'futures_winner',
      prompt: `Who holds the ${t.title} after ${target.title}?`,
      // the holder, then the top contenders (their title picture first), then everyone else
      options: [...names.map((n, i) => opt(n, norm(n) === norm(t.holder) ? POINTS.holder : i <= TITLE_CONTENDERS ? POINTS.challenger : POINTS.outsider)), someoneElse()],
    });
  }
  for (const b of story.filter((r) => r.kind === 'mitb' && r.active)) {
    qs.push({
      key: `booker:cashin:${norm(b.holder)}`,
      kind: 'futures_yes_no',
      prompt: `Will ${b.holder} cash in Money in the Bank before ${target.title} is over?`,
      options: [opt('Yes', POINTS.cashYes, { key: 'yes' }), opt('No', POINTS.cashNo, { key: 'no', lockPenalty: POINTS.cashNoPenalty })],
    });
  }
  return qs;
}

/** Names that should be added to an open Booker question (a new champion, a newly declared Rumble entrant). */
export function bookerTopUp(key: string, existing: string[], ctx: { story: StoryRow[]; rumbles: { key: string; sides: Side[] }[] }): { label: string; points: number }[] {
  const have = new Set(existing.map(norm));
  const add = (names: string[], points: number) => uniq(names).filter((n) => !have.has(norm(n))).map((label) => ({ label, points }));
  const [, type, ref] = key.split(':');
  if (type === 'rumble') return add(ctx.rumbles.find((r) => r.key === ref)?.sides.flatMap((s) => s.names) ?? [], POINTS.rumble);
  if (type === 'holder') {
    const holders = ctx.story.filter((r) => r.kind === 'champion' && r.active && titleKey(r.title) === ref).map((r) => r.holder);
    return add(holders, POINTS.challenger);
  }
  return [];
}

/**
 * Fills an open card from a freshly built one: questions it doesn't have yet, and names for
 * questions that are still short of their usual list (never past the cap, so lists don't keep
 * growing week after week). Repairs a card that was made from thin data.
 */
export function bookerFill(fresh: BookerQuestion[], existing: { key: string; labels: string[]; points?: number[] }[]): {
  questions: BookerQuestion[]; names: { key: string; add: { label: string; points: number }[] }[];
  /** new prices for names already on the card (only applied to questions nobody has picked yet) */
  prices: { key: string; label: string; points: number }[];
} {
  const byKey = new Map(existing.map((e) => [e.key, e]));
  const questions = fresh.filter((q) => !byKey.has(q.key));
  const names: { key: string; add: { label: string; points: number }[] }[] = [];
  const prices: { key: string; label: string; points: number }[] = [];
  for (const q of fresh) {
    const e = byKey.get(q.key);
    if (!e || q.kind !== 'futures_winner') continue;
    if (e.points) {
      for (const o of q.options) {
        const i = e.labels.findIndex((l) => norm(l) === norm(o.label));
        if (i >= 0 && e.points[i] !== undefined && e.points[i] !== o.points) prices.push({ key: q.key, label: e.labels[i], points: o.points });
      }
    }
    const cap = q.key.startsWith('booker:rumble:') ? MAX_RUMBLE_NAMES : MAX_TITLE_NAMES;
    const have = new Set(e.labels.map(norm));
    const room = cap - e.labels.filter((l) => norm(l) !== norm(SOMEONE_ELSE)).length;
    if (room <= 0) continue;
    const add = q.options.filter((o) => !o.isCatchAll && !have.has(norm(o.label))).slice(0, room).map((o) => ({ label: o.label, points: o.points }));
    if (add.length) names.push({ key: q.key, add });
  }
  return { questions, names, prices };
}

export interface AnswerCtx {
  story: StoryRow[];
  /** the PLE's settled questions: key → state and correct labels */
  target: Map<string, { status: string; correctLabels: string[] }>;
  targetEndsAt: string;
  bookerOpenedAt: string;
}
export type BookerAnswer = { optionKeys: string[] | 'void'; evidence: string } | null;

/** The answer to a Booker question once the PLE is settled (null = not clear; it waits, then voids). */
export function bookerAnswer(key: string, options: { key: string; label: string; isCatchAll: boolean }[], ctx: AnswerCtx): BookerAnswer {
  const [, type, ref] = key.split(':');
  const pick = (label: string) => options.find((o) => !o.isCatchAll && norm(o.label) === norm(label))?.key ?? options.find((o) => o.isCatchAll)?.key ?? null;
  if (type === 'rumble') {
    const q = ctx.target.get(`${ref}:winner`);
    if (!q) return null;
    if (q.status === 'void') return { optionKeys: 'void', evidence: 'The Rumble question was voided' };
    if (q.status !== 'settled' || q.correctLabels.length !== 1) return null;
    const k = pick(q.correctLabels[0]);
    return k ? { optionKeys: [k], evidence: `${q.correctLabels[0]} won` } : null;
  }
  if (type === 'holder') {
    const holders = uniq(ctx.story.filter((r) => r.kind === 'champion' && r.active && titleKey(r.title) === ref).map((r) => r.holder));
    if (holders.length !== 1) return null;
    const k = pick(holders[0]);
    return k ? { optionKeys: [k], evidence: `${holders[0]} is champion after the show` } : null;
  }
  if (type === 'cashin') {
    const rows = ctx.story.filter((r) => r.kind === 'mitb' && norm(r.holder) === ref).sort((a, b) => (b.since ?? '').localeCompare(a.since ?? ''));
    const row = rows[0];
    if (!row) return null;
    if (row.active) return { optionKeys: ['no'], evidence: `${row.holder} still holds the briefcase` };
    const at = row.updated_at ? Date.parse(row.updated_at) : NaN;
    if (!isNaN(at) && at >= Date.parse(ctx.bookerOpenedAt) && at <= Date.parse(ctx.targetEndsAt) + 24 * 3600_000) return { optionKeys: ['yes'], evidence: `${row.holder} cashed in` };
    return null;
  }
  return null;
}

/**
 * The known main roster. Tells men from women when the recent matches alone can't, and every
 * name here is on the Booker lists even if the app hasn't seen them wrestle yet.
 */
export const STAR_SEEDS = {
  men: ['Cody Rhodes', 'Roman Reigns', 'Gunther', 'Seth Rollins', 'CM Punk', 'Drew McIntyre', 'Randy Orton', 'LA Knight', 'Jey Uso', 'Jimmy Uso', 'Bron Breakker', 'Solo Sikoa', 'Jacob Fatu', 'Logan Paul', 'Rey Mysterio', 'Dominik Mysterio', 'Finn Bálor', 'Damian Priest', 'Sami Zayn', 'Kevin Owens', 'Oba Femi', 'Bronson Reed', 'AJ Styles', 'Penta', 'Carmelo Hayes', 'Trick Williams', 'Baron Corbin', 'Zilla Fatu', 'Chad Gable', 'Ethan Page', 'Brock Lesnar', 'Sheamus', 'Braun Strowman', 'Kofi Kingston', 'Xavier Woods', 'Shinsuke Nakamura', 'Rusev', 'Andrade', 'Austin Theory', 'Grayson Waller', 'Ludwig Kaiser', 'JD McDonagh', 'Tama Tonga', 'Aleister Black', 'Big E', 'Je\'Von Evans', 'Joe Hendry'],
  women: ['Rhea Ripley', 'Bianca Belair', 'Becky Lynch', 'Charlotte Flair', 'IYO SKY', 'Liv Morgan', 'Tiffany Stratton', 'Nia Jax', 'Jade Cargill', 'Stephanie Vaquer', 'Naomi', 'Asuka', 'Bayley', 'Lyra Valkyria', 'Roxanne Perez', 'Giulia', 'Jordynne Grace', 'Raquel Rodriguez', 'Chelsea Green', 'Alexa Bliss', 'Paige', 'Sol Ruca', 'Jacy Jayne', 'Kairi Sane', 'Zelina Vega', 'Michin', 'B-Fab', 'Lash Legend', 'Candice LeRae', 'Ivy Nile', 'Maxxine Dupri', 'Natalya', 'Shayna Baszler', 'Zoey Stark', 'Piper Niven', 'Dakota Kai', 'Kelani Jordan', 'Tatum Paxley', 'Blake Monroe'],
};
