/**
 * Reads a results article (plain text) and turns it into answers for the card's questions.
 * Deliberately deterministic — no AI. Rules that keep it honest:
 *  - it only ever answers with one of the question's own options;
 *  - every answer keeps the exact sentence it came from as evidence;
 *  - if a page says two different things (or the wording is ambiguous) the answer is "unknown";
 *  - if it can't find the result at all it says nothing, so the question just waits.
 * One source is never enough on its own: consensus.ts needs two sources to agree.
 *
 * Tuned against real results pages (wwe.com, Fightful, Wrestling Inc, Sacnilk, Khel Now, CBS,
 * Sportskeeda): "A def. B", "Result: A defeated B by pinfall", "Heading: A (c) def. B via DQ",
 * "A Defeats B", summary sentences listing several matches, and Rumble prose.
 */
import type { ReportAnswer } from './consensus.ts';
import { slug } from './templates.ts';

export interface ParsableOption {
  id: string;
  key: string;
  label: string;
  isCatchAll?: boolean;
}

export interface ParsableQuestion {
  id: string;
  kind: string;
  /** shown question text — cash-in questions name the briefcase holder in it */
  prompt?: string | null;
  matchKey?: string | null;
  options: ParsableOption[];
}

export interface ParsableMatch {
  key: string;
  /** e.g. "Men's Royal Rumble" — a Rumble winner line must name it */
  name?: string | null;
  stipulation?: string | null;
  sides: { label: string; names: string[] }[];
  /** index of the side that holds the title going in (title matches) */
  championSide?: number | null;
}

export interface ParseOptions {
  /** the show's date (ISO). Sentences dated to a different show are ignored. */
  showDate?: string | null;
}

export interface ParsedAnswer {
  questionId: string;
  answer: ReportAnswer;
  evidence: string;
}

// ── text helpers ────────────────────────────────────────────────────────────────────────────
/** words only: "Cruz Montana & Carmelo Hayes" → " cruz montana and carmelo hayes " */
const norm = (s: string) => ` ${slug(s).replace(/-/g, ' ')} `;
const has = (text: string, name: string) => name.trim().length > 1 && norm(text).includes(norm(name));
/** lower-case, accents and curly quotes removed, punctuation kept (for "#30", "No. 1", "(c)") */
const lite = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").toLowerCase();

const ABBREVIATIONS = /\b(def|vs|v|no|st|jr|sr|mr|ms|dr|nos)\./gi;

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .replace(ABBREVIATIONS, '$1\u0000') // "def." "vs." "No." are not sentence ends
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z#"“])/)
    .map((s) => s.replace(/\u0000/g, '.').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** HTML → text the parser can read (block elements become new lines, entities decoded). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h\d|tr|td|th|section|article|blockquote)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&rsquo;|&lsquo;|&apos;/g, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&ndash;|&mdash;/g, '–')
    .replace(/[ \t]+/g, ' ');
}

// ── dates: ignore "related article" headlines about other shows ────────────────────────────
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function datesIn(line: string): Date[] {
  const out: Date[] = [];
  const l = line.toLowerCase();
  for (const m of l.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g)) {
    out.push(new Date(Date.UTC(Number(m[3]), MONTHS.indexOf(m[1].slice(0, 3)), Number(m[2]))));
  }
  for (const m of l.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/g)) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    out.push(new Date(Date.UTC(y, Number(m[1]) - 1, Number(m[2]))));
  }
  return out;
}

function aboutAnotherShow(line: string, showDate?: string | null): boolean {
  if (!showDate) return false;
  const show = Date.parse(showDate);
  const ds = datesIn(line);
  // a line that mentions a date more than a day away from this show is about some other show
  return ds.length > 0 && ds.every((d) => Math.abs(d.getTime() - show) > 1.5 * 86400_000);
}

// ── units: whole sentences, plus their clauses ("A def. B, C def. D, and E def. F") ─────────
interface Unit {
  text: string;
  /** the sentence it came from (evidence) */
  line: string;
}

function unitsOf(lines: string[]): Unit[] {
  const out: Unit[] = [];
  for (const line of lines) {
    // "Heading A vs. B Result: A defeated B" → only the part after the last "Result:" counts
    const m = line.match(/^(.*)\bresults?\s*:\s*(.+)$/i);
    const base = m && /\bvs?\.?\s/i.test(m[1]) ? m[2] : line;
    const seen = new Set<string>();
    const add = (t: string) => {
      const x = t.trim();
      if (x && !seen.has(x)) { seen.add(x); out.push({ text: x, line }); }
    };
    const clauses = base.split(/;\s+|\s+\|\s+|,\s+(?=(?:and\s+)?[A-Z#])/);
    // a sentence reporting several results is read clause by clause, never as a whole
    const verbs = (norm(base).match(new RegExp(VERB_RE.source, 'g')) ?? []).length;
    if (!(clauses.length > 1 && verbs > 1)) add(base);
    for (const c of clauses) add(c.replace(/^and\s+/i, ''));
  }
  return out;
}

// ── match winner ────────────────────────────────────────────────────────────────────────────
const VERB_WORDS = ['def', 'defeat', 'defeats', 'defeated', 'beat', 'beats', 'pinned', 'pins', 'submitted', 'submits', 'retain', 'retains', 'retained', 'won', 'wins', 'overcame', 'outlasted'];
const VERB_RE = new RegExp(` (${VERB_WORDS.join('|')}) `);
/** previews, history and hypotheticals: "will defend", "since dethroning", "last week", "could win" */
const NOT_A_RESULT = /\b(will|would|could|should|might|set to|slated|scheduled|is booked|are booked|going to|hopes? to|looks? to|aims? to|wants? to|since|last (week|month|year)|previously|earlier this (year|month)|rematch from|preview|predict\w*|odds)\b/i;
const NO_RESULT = /no contest|\bdraw\b|double count[- ]?out|time[- ]limit draw|went to a time limit/i;

type Side = ParsableMatch['sides'][number];
/** a side's names; "The 946" is also written plain "946" ("946 def. Seth Rollins & CM Punk") */
const aliases = (s: Side) => {
  const all = [s.label, ...s.names];
  for (const n of [...all]) { const bare = n.replace(/^the\s+/i, ''); if (bare !== n && bare.trim().length >= 3) all.push(bare); }
  return all.filter((n) => n.trim().length > 1);
};

/** every place a side is named in normalised text: [start, end] */
function spans(n: string, s: Side): [number, number][] {
  const out: [number, number][] = [];
  for (const a of aliases(s)) {
    const na = norm(a).trimEnd();
    let i = n.indexOf(na);
    while (i >= 0) {
      out.push([i, i + na.length]);
      i = n.indexOf(na, i + 1);
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

function sidesNamed(text: string, m: ParsableMatch): number {
  const n = norm(text);
  return m.sides.filter((s) => spans(n, s).length > 0).length;
}

/**
 * "A def. B" shape: the unit (after any "Heading:") starts with a side, and the result verb
 * follows it with no other side named in between. Returns the side index, or null.
 */
function structuredWinner(text: string, m: ParsableMatch): number | null {
  const seg = text.includes(': ') ? text.slice(text.lastIndexOf(': ') + 2) : text;
  const n = norm(seg).replace(/^ (result|results|winner|winners|and|then) /, ' ');
  const verb = n.search(VERB_RE);
  if (verb < 0) return null;
  let first: { side: number; start: number; end: number } | null = null;
  m.sides.forEach((s, i) => {
    for (const [a, b] of spans(n, s)) if (!first || a < first.start) first = { side: i, start: a, end: b };
  });
  if (!first) return null;
  const f = first as { side: number; start: number; end: number };
  if (f.start > 45 || f.end > verb) return null; // a long lead-in, or the verb comes first
  const lead = n.slice(0, f.start);
  if (VERB_RE.test(lead + ' ')) return null;
  // nothing from another side between the winner's name and the verb
  const between = n.slice(f.end, verb + 1);
  if (m.sides.some((s, i) => i !== f.side && spans(` ${between} `, s).length > 0)) return null;
  if (between.length > 45) return null;
  return f.side;
}

/** Looser prose fallback: the side named closest before the result verb. */
function proseWinner(text: string, m: ParsableMatch): number | null {
  const n = norm(text);
  const verb = n.search(VERB_RE);
  if (verb < 0) return null;
  let best = -1;
  let bestEnd = -1;
  m.sides.forEach((s, i) => {
    for (const [, b] of spans(n, s)) if (b <= verb + 1 && b > bestEnd) { best = i; bestEnd = b; }
  });
  return best >= 0 ? best : null;
}

const NEAR_MISS = /broke up the pin|kick(?:s|ed)? out|near[- ]?fall|attempt|almost|nearly|two count|2 count/i;

function finishOf(text: string): string | 'unknown' | null {
  const l = text.toLowerCase();
  const found = new Set<string>();
  if (NO_RESULT.test(l)) found.add('nc');
  else if (/disqualif|\bdq\b|count[- ]?out|countout/.test(l)) found.add('dq');
  if (/referee stoppage|ref stoppage|\bknock ?out\b|\btko\b/.test(l)) found.add('other');
  if (!NEAR_MISS.test(l)) {
    if (/\bsubmission\b|\bsubmitted\b|\bsubmits\b|tap(?:s|ped)? out|made .{1,30} tap|forced .{1,30} to tap/.test(l)) found.add('submission');
    if (/pinfall|\bpin(?:s|ned)?\b|three count|1-2-3|roll[- ]?up/.test(l)) found.add('pinfall');
  }
  if (/escap(?:e|ed|es|ing) the cage|by escape|via escape/.test(l)) found.add('escape');
  if (found.size === 0) return null;
  return found.size === 1 ? [...found][0] : 'unknown';
}

const RETAIN = /retain|still champion|and still\b/i;
const CHANGE = /new champion|to win the .{0,60}(title|championship)|captur\w* the|to become (the )?(new )?.{0,40}champion|wins? the .{0,60}(title|championship)|won the .{0,60}(title|championship)|crowned|dethron/i;

interface MatchReading {
  winner: number | 'none' | 'unknown' | null;
  winnerEvidence: string;
  finish: string | 'unknown' | null;
  finishEvidence: string;
  title: 'yes' | 'no' | 'unknown' | null;
  titleEvidence: string;
  units: Unit[];
}

/**
 * "Winner: Chad Gable via Pinfall", "Winners and STILL Tag Team Champions: Evans & Penta",
 * "The winner of the Singles Match, Chad Gable!" — a line that declares the winner on its own,
 * naming only them. Returns the named part, or null.
 */
const DECLARED = /^(?:[-–—•*\s]*)(?:the\s+)?winners?\b(?:\s+(?:and|&)\s+(?:still|new)\b[^:,!]{0,90})?(?:\s+of\s+(?:the\s+)?[^:,!]{1,60})?\s*[:,]\s*(.+?)[!.]?$/i;
export interface DeclaredWinner { line: string; side: number }

/** Each declared-winner line, given to the one match (and side) it names — skipped if it could be two. */
function declaredWinners(lines: string[], matches: ParsableMatch[]): Map<string, DeclaredWinner[]> {
  const out = new Map<string, DeclaredWinner[]>();
  for (const line of lines) {
    const d = line.match(DECLARED);
    if (!d || NOT_A_RESULT.test(line)) continue;
    const who = norm(d[1]);
    const hits = matches.flatMap((mm) => mm.sides.map((sd, i) => ({ key: mm.key, i, sd })).filter((x) => spans(who, x.sd).length > 0));
    if (new Set(hits.map((h) => h.key)).size !== 1 || new Set(hits.map((h) => h.i)).size !== 1) continue;
    out.set(hits[0].key, [...(out.get(hits[0].key) ?? []), { line, side: hits[0].i }]);
  }
  return out;
}

/** Everything one page says about one match, with internal contradictions turned into "unknown". */
function readMatch(units: Unit[], m: ParsableMatch, declared: DeclaredWinner[] = []): MatchReading {
  const need = Math.min(2, m.sides.length);
  const about = units.filter((u) => sidesNamed(u.text, m) >= need && !NOT_A_RESULT.test(u.text));

  const votes = new Map<string, Unit>();
  for (const d of declared) if (!votes.has(String(d.side))) votes.set(String(d.side), { text: d.line, line: d.line });
  // "A was pinned by B" reads backwards: never taken as A winning
  const forwards = about.filter((u) => !PASSIVE.test(u.text));
  const structured = forwards.filter((u) => NO_RESULT.test(u.text) || structuredWinner(u.text, m) !== null);
  const pool = structured.length ? structured : forwards.filter((u) => VERB_RE.test(norm(u.text)));
  for (const u of pool) {
    const w = NO_RESULT.test(u.text) ? 'none' : structured.length ? structuredWinner(u.text, m) : proseWinner(u.text, m);
    if (w !== null && !votes.has(String(w))) votes.set(String(w), u);
  }
  let winner: MatchReading['winner'] = null;
  let winnerEvidence = '';
  if (votes.size === 1) {
    const [[k, u]] = [...votes.entries()];
    winner = k === 'none' ? 'none' : Number(k);
    winnerEvidence = u.line;
  } else if (votes.size > 1) {
    winner = 'unknown';
    winnerEvidence = [...votes.values()].map((u) => u.line).join(' ⟂ ');
  }

  const finishes = new Map<string, Unit>();
  for (const u of [...(structured.length ? structured : about), ...declared.map((d) => ({ text: d.line, line: d.line }))]) {
    const f = finishOf(u.text);
    if (f) finishes.set(f, u);
  }
  const finish = finishes.size === 1 ? [...finishes.keys()][0] : finishes.size > 1 ? 'unknown' : null;
  const finishEvidence = [...finishes.values()].map((u) => u.line).join(' ⟂ ');

  const titleVotes = new Map<string, Unit>();
  for (const u of [...about, ...declared.map((d) => ({ text: d.line, line: d.line }))]) {
    const r = RETAIN.test(u.text), c = CHANGE.test(u.text);
    if (r && !c) titleVotes.set('no', u);
    else if (c && !r) titleVotes.set('yes', u);
    else if (r && c) titleVotes.set('unknown', u);
  }
  let title: MatchReading['title'] = titleVotes.size === 1 ? ([...titleVotes.keys()][0] as 'yes' | 'no' | 'unknown') : titleVotes.size > 1 ? 'unknown' : null;
  let titleEvidence = [...titleVotes.values()].map((u) => u.line).join(' ⟂ ');
  // No explicit "retains"/"new champion": work it out from who won, when we know who the champion is.
  if (title === null && m.championSide != null && typeof winner === 'number') {
    const noDqStip = ['ladder', 'no_dq', 'cage', 'i_quit', 'last_man_standing', 'submission_match'].includes(m.stipulation ?? '');
    if (winner === m.championSide) title = 'no';
    else if (noDqStip || finish === 'pinfall' || finish === 'submission') title = 'yes';
    titleEvidence = winnerEvidence;
  } else if (title === null && winner === 'none' && m.championSide != null) {
    title = 'no'; // titles don't change hands on a no contest / draw
    titleEvidence = winnerEvidence;
  }
  return { winner, winnerEvidence, finish, finishEvidence, title, titleEvidence, units: about };
}

// ── Rumble / battle royal helpers ───────────────────────────────────────────────────────────
interface Found { start: number; end: number; opt: ParsableOption }

/** Where each option's name appears (lite text, whole words). Unique surnames count too. */
function findPeople(l: string, opts: ParsableOption[]): Found[] {
  const people = opts.filter((o) => !o.isCatchAll);
  const lastWord = (s: string) => lite(s).trim().split(/\s+/).pop() ?? '';
  const surnameCount = new Map<string, number>();
  for (const o of people) surnameCount.set(lastWord(o.label), (surnameCount.get(lastWord(o.label)) ?? 0) + 1);
  const out: Found[] = [];
  for (const o of people) {
    const forms = [lite(o.label)];
    const sn = lastWord(o.label);
    if (sn.length >= 4 && surnameCount.get(sn) === 1 && sn !== lite(o.label)) forms.push(sn);
    for (const f of forms) {
      let i = l.indexOf(f);
      while (i >= 0) {
        const before = l[i - 1] ?? ' ';
        const after = l[i + f.length] ?? ' ';
        if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) out.push({ start: i, end: i + f.length, opt: o });
        i = l.indexOf(f, i + 1);
      }
    }
  }
  // drop surname hits that sit inside a full-name hit
  return out.filter((a) => !out.some((b) => b !== a && b.start <= a.start && b.end >= a.end && b.end - b.start > a.end - a.start));
}

/** The person named right before position `at` (the subject: "X entered at No. 1"). */
function subjectBefore(l: string, found: Found[], at: number, maxGap: number): ParsableOption | null {
  const before = found.filter((f) => f.end <= at).sort((a, b) => b.end - a.end)[0];
  if (!before) return null;
  const gap = l.slice(before.end, at);
  if (gap.length > maxGap || /[,;.!?]/.test(gap.replace(/\bno\.|\bvs\./g, ''))) return null;
  return before.opt;
}

function collect(q: ParsableQuestion, hits: { opt: ParsableOption; line: string }[]): ParsedAnswer | null {
  if (!hits.length) return null;
  const ids = [...new Set(hits.map((h) => h.opt.id))];
  if (ids.length === 1) return { questionId: q.id, answer: ids, evidence: hits[0].line };
  return { questionId: q.id, answer: null, evidence: hits.map((h) => h.line).join(' ⟂ ') };
}

function rumbleWinner(lines: string[], q: ParsableQuestion, m: ParsableMatch, year: number | null): ParsedAnswer | null {
  // "men's" / "women's" in the match name must match the article's, so the other Rumble can't leak in
  const gender = (lite(m.name ?? '').match(/\b(men|women)'?s\b/) ?? [])[1] ?? null;
  const hits: { opt: ParsableOption; line: string }[] = [];
  for (const line of lines.filter((x) => !NOT_A_RESULT.test(x))) {
    const l = lite(line);
    const found = findPeople(l, q.options);
    for (const mm of l.matchAll(/\b(?:wins|won)\s+(?:the\s+)?(?:(\d{4})\s+)?(?:(men|women)'?s\s+)?royal rumble/g)) {
      if (year && mm[1] && Number(mm[1]) !== year) continue; // a past year's Rumble
      if (mm[2] && gender && mm[2] !== gender) continue; // the other Rumble
      const who = subjectBefore(l, found, mm.index!, 3);
      if (who) hits.push({ opt: who, line });
    }
  }
  return collect(q, hits);
}

/** The person named right after position `at` ("Most eliminations: X"). */
function personAfter(l: string, found: Found[], at: number, maxGap: number): ParsableOption | null {
  const after = found.filter((f) => f.start >= at).sort((a, b) => a.start - b.start)[0];
  if (!after || after.start - at > maxGap) return null;
  return after.opt;
}

function rumblePhrase(lines: string[], q: ParsableQuestion, phrase: RegExp, multi = false, label?: RegExp): ParsedAnswer | null {
  const hits: { opt: ParsableOption; line: string }[] = [];
  for (const line of lines.filter((x) => !NOT_A_RESULT.test(x))) {
    const l = lite(line);
    const found = findPeople(l, q.options);
    // results-list form: "Most eliminations: X (6)", "First eliminated: X", "Iron man: X"
    if (label) {
      for (const mm of l.matchAll(label)) {
        const who = personAfter(l, found, mm.index! + mm[0].length, 3);
        if (who) hits.push({ opt: who, line });
      }
    }
    for (const mm of l.matchAll(phrase)) {
      if (multi) {
        // "X and Y tied for the most eliminations": everyone named in the clause right before
        const startClause = Math.max(l.lastIndexOf(',', mm.index!), l.lastIndexOf('.', mm.index! - 1), 0);
        const inClause = found.filter((f) => f.start >= startClause && f.end <= mm.index!);
        if (/tied/.test(mm[0]) && inClause.length > 1) {
          for (const f of inClause) hits.push({ opt: f.opt, line });
          continue;
        }
      }
      const who = subjectBefore(l, found, mm.index!, 6);
      if (who) hits.push({ opt: who, line });
    }
  }
  if (multi && hits.length) {
    const ids = [...new Set(hits.map((h) => h.opt.id))];
    const lines_ = [...new Set(hits.map((h) => h.line))];
    return { questionId: q.id, answer: lines_.length === 1 ? ids : ids.length === 1 ? ids : null, evidence: lines_.join(' ⟂ ') };
  }
  return collect(q, hits);
}

function rumbleEntrant(lines: string[], q: ParsableQuestion, n: number): ParsedAnswer | null {
  const hits: { opt: ParsableOption; line: string }[] = [];
  for (const line of lines) {
    const l = lite(line);
    const found = findPeople(l, q.options);
    for (const mm of l.matchAll(/(?:#|\bno\.?\s?|\bnumber\s)(\d{1,2})(?!\d)/g)) {
      if (Number(mm[1]) !== n) continue;
      const at = mm.index!;
      const pre = l.slice(Math.max(0, at - 50), at);
      const paren = /\(\s*$/.test(pre);
      const entering = /\b(enter\w*|entry|entrant|came in|coming in|joined|starting|started|kicked (?:things|it) off)\b[^,;()]{0,30}$/.test(pre);
      // "X was the #1 entrant" / "X was the No. 30 entry"
      const post = l.slice(at + mm[0].length, at + mm[0].length + 12);
      const wasThe = /\b(?:was|were|is) the\s*$/.test(pre) && /^\s*(?:entrant|entry|spot|overall)\b/.test(post);
      if (!paren && !entering && !wasThe) continue;
      const who = subjectBefore(l, found, paren ? at - pre.length + pre.lastIndexOf('(') : at, paren ? 2 : 45);
      if (who) hits.push({ opt: who, line });
    }
  }
  return collect(q, hits);
}

// ── elimination matches (Survivor Series, Chamber, battle royals) ───────────────────────────
/** Named eliminations in report order: "A eliminated B", "B was eliminated". Pronouns are never guessed. */
function eliminationOrder(lines: string[], q: ParsableQuestion): { opt: ParsableOption; line: string }[] {
  const out: { opt: ParsableOption; line: string }[] = [];
  for (const line of lines.filter((x) => !NOT_A_RESULT.test(x))) {
    const l = lite(line);
    const found = findPeople(l, q.options);
    const hits: { at: number; opt: ParsableOption }[] = [];
    for (const mm of l.matchAll(/\beliminat(?:ed|es|e|ing)\s+/g)) {
      const who = personAfter(l, found, mm.index! + mm[0].length, 1);
      if (who) hits.push({ at: mm.index!, opt: who });
    }
    for (const mm of l.matchAll(/\s(?:was|is|gets|got|were)\s+(?:quickly\s+|first\s+|then\s+)?eliminated\b/g)) {
      const who = subjectBefore(l, found, mm.index!, 1);
      if (who) hits.push({ at: mm.index!, opt: who });
    }
    for (const h of hits.sort((a, b) => a.at - b.at)) if (!out.some((o) => o.opt.id === h.opt.id)) out.push({ opt: h.opt, line });
  }
  return out;
}

/** "Is there a sole survivor?" — "Yes — X" only if X is clearly the last one standing for the winners. */
function soleSurvivor(lines: string[], q: ParsableQuestion, winnerNames: string[] | null): ParsedAnswer | null {
  const people = q.options.filter((o) => o.key !== 'no').map((o) => ({ ...o, label: o.label.replace(/^Yes(?: —|:) /, '') }));
  const no = q.options.find((o) => o.key === 'no');
  const elim = eliminationOrder(lines, { ...q, options: people });
  const hits: { id: string; line: string }[] = [];
  for (const line of lines.filter((x) => !NOT_A_RESULT.test(x))) {
    const l = lite(line);
    const found = findPeople(l, people);
    for (const mm of l.matchAll(/\b(?:was|remained|stood as|emerged as|ended as)\s+(?:the\s+)?(?:sole survivor|last (?:one|man|woman|member|person) standing)/g)) {
      const who = subjectBefore(l, found, mm.index!, 2);
      if (!who) continue;
      const onWinners = !winnerNames || winnerNames.some((n) => lite(n) === lite(who.label));
      const laterOut = elim.some((e) => e.opt.id === who.id);
      if (onWinners && !laterOut) hits.push({ id: who.id, line });
    }
    for (const mm of l.matchAll(/\bsole survivor\s*(?:was|:|–|-)\s*/g)) {
      const who = personAfter(l, found, mm.index! + mm[0].length, 2);
      if (who) hits.push({ id: who.id, line });
    }
    if (no && /\b(?:survivors? (?:were|was)|survived|were the survivors|remained)\b/.test(l)) {
      const named = found;
      const both = /\b(and|&)\b/.test(l) && new Set(named.map((f) => f.opt.id)).size >= 2 && /\b(?:both|survived|survivors)\b/.test(l) && !/\bsole\b/.test(l);
      if (both) hits.push({ id: no.id, line });
    }
  }
  if (!hits.length) return null;
  const ids = [...new Set(hits.map((h) => h.id))];
  return ids.length === 1 ? { questionId: q.id, answer: ids, evidence: hits[0].line } : { questionId: q.id, answer: null, evidence: hits.map((h) => h.line).join(' ⟂ ') };
}

// ── Money in the Bank cash-ins ─────────────────────────────────────────────────────────────
/** The holder named in a cash-in question: "Will Penta (men's briefcase) cash in…" / "If Penta cashes in…". */
export function cashInHolder(prompt: string | null | undefined): string | null {
  const m = (prompt ?? '').match(/^Will (.+?)(?: \([^)]*\))? cash in\b/) ?? (prompt ?? '').match(/^If (.+?) cashes in\b/);
  return m ? m[1].trim() : null;
}

const CASH = /\bcash(?:es|ed|ing)?[- ]in\b|\bcash-in\b|\bcashed in\b/i;
// talk about a cash-in that hasn't happened (predictions, fans, "should") is ignored completely
const SPECULATION = /\b(will|would|could|should|might|may|plans? to|wants? to|threaten\w*|teas\w*|hint\w*|future|someday|eventually|rumou?r\w*|predict\w*|commenter|comments?|fans?|didn't|did not|never|no cash-?in|hasn't|has not|yet to|still holds?|holder|holding|when|whenever|if|once|imagine|scenario|whether|until|difficult|likely|expect\w*|possib\w*|chance)\b|\?/i;
// "yes" needs it to have happened: past tense, or a cash-in that ended in a result
const HAPPENED = /\bcashed in\b|\bcash-?in (?:was|attempt was) (?:successful|unsuccessful)|\b(?:successful|failed|unsuccessful) cash-?in\b|\bcash(?:es|ing)? in\b.{0,80}\b(?:wins?|won|pins?|pinned|becomes?|became|captur\w*|defeat\w*|to win)\b/i;
// a cash-in that was started but stopped is unclear: a person decides
const NOT_REALLY = /\b(almost|attempt\w*|tr(?:y|ied|ies) to|nearly|stopp\w*|prevent\w*|thwart\w*|before (?:he|she|they) could|interrupt\w*)\b/i;
// a page only counts as a full report if it actually reports results (not just the advertised lineup)
const RESULT_LINE = /\b(def\.|defeated|defeats|retain(?:s|ed)|pinned|via (?:pinfall|submission|disqualification|count-?out)|picked up the win|earn(?:s|ed)? the win)\b|^(?:[-–—•*\s]*)(?:the\s+)?winners?\b.{0,100}[:,]/i;
const WON = /\b(won|wins|win|to become|became|new [\w' ]*champion|captur\w*|claim\w*|successful(?:ly)?)\b/i;
const LOST = /\b(failed|unsuccessful(?:ly)?|lost|loses|came up short|retain\w*|survived)\b/i;

/**
 * Did the holder cash in tonight? "Yes" needs a plain sentence saying so. "No" is only given from a
 * full results report (long enough to be the whole show) that never mentions them cashing in.
 * Anything teased, stopped or unclear goes to the admin.
 */
function readCashIn(lines: string[], q: ParsableQuestion): ParsedAnswer | null {
  const holder = cashInHolder(q.prompt);
  if (!holder) return null;
  const forms = [holder, holder.split(' ').length > 1 ? holder.split(' ').slice(-1)[0] : null].filter((x): x is string => !!x && x.length > 2);
  const named = (l: string) => forms.some((f) => new RegExp(`\\b${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(l));
  const hits = lines.filter((l) => CASH.test(l) && named(l) && !SPECULATION.test(l));
  const clear = hits.filter((l) => !NOT_REALLY.test(l) && HAPPENED.test(l));
  const fullReport = lines.filter((l) => RESULT_LINE.test(l)).length >= 2;
  const opt = (k: string) => q.options.find((o) => o.key === k)?.id;
  let cashed: 'yes' | 'no' | null = null;
  let evidence = '';
  if (clear.length) { cashed = 'yes'; evidence = clear[0]; }
  else if (hits.length) return { questionId: q.id, answer: null, evidence: hits[0] };
  else if (fullReport) { cashed = 'no'; evidence = `No cash-in by ${holder} in the full results`; }
  if (!cashed) return null;

  if (q.kind === 'mitb_cash_in') {
    const id = opt(cashed);
    return id ? { questionId: q.id, answer: [id], evidence } : null;
  }
  // success question: void when there was no cash-in
  if (cashed === 'no') return { questionId: q.id, answer: 'void', evidence };
  const around = clear.join(' ');
  const won = WON.test(around.replace(CASH, ''));
  const lost = LOST.test(around);
  if (won === lost) return { questionId: q.id, answer: null, evidence };
  const id = opt(won ? 'yes' : 'no');
  return id ? { questionId: q.id, answer: [id], evidence } : null;
}

// ── who scored the fall, from a match write-up ──────────────────────────────────────────────
/** the phrase that ends a match: "for the win", "for the three count", "securing the pinfall", "got the pin" */
const FINISHER = /\b(?:for the (?:win|victory|pin(?:fall)?|three[- ]count|three|1-2-3|submission(?: win)?)|(?:secur(?:e|es|ed|ing)|gets?|got|getting|picks? up|picked up|picking up|scor(?:e|es|ed|ing)|earn(?:s|ed|ing)?) the (?:pin(?:fall)?|three[- ]count|1-2-3|win|victory|submission)|pinned|pins|submitted|submits|forc(?:e|es|ed|ing) .{1,30} to tap|ma(?:de|kes?) .{1,30} tap)\b/i;
const PASSIVE = /\b(?:was|were|gets?|got) (?:pinned|submitted) by\b/i;
/** where a sentence starts a new action: ", and Green delivers…", "; Green…", " as Green…" */
const CLAUSE = /[,;:]\s+(?:and|but|then|before|as|while|when|until)?\s*(?=[A-Z])|\s+(?:and|but|then|before|as|while|when|until)\s+(?=[A-Z])/g;
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Each sentence in the write-up that finishes this match, and who it says did it. A person is
 * found by full name, or by a first or last name only they have on this match (capitalised, so
 * "Green" the wrestler, not the colour). The scorer is the first person named in the clause that
 * ends the match, on the winning side when that's known. Near falls never count.
 */
function storyScorers(lines: string[], q: ParsableQuestion, m: ParsableMatch, winner: number | null): Map<string, string> {
  const opts = q.options.filter((o) => !o.isCatchAll);
  // "The", "and" etc. never identify anyone ("The Profits" is not "The 946")
  const words = (l: string) => l.split(/[\s&]+/).filter((w) => w.length >= 3 && !/^(the|and|of|del|von|van)$/i.test(w));
  const patterns = opts.map((o) => {
    const own = words(o.label).filter((w) => opts.every((x) => x === o || !words(x.label).some((y) => y.toLowerCase() === w.toLowerCase())));
    return { o, side: m.sides.findIndex((sd) => sd.names.some((n) => n.toLowerCase() === o.label.toLowerCase())), re: new RegExp(`(?<![\\w'’-])(?:${[o.label, ...own].map(esc).join('|')})(?![\\w-])`, 'g') };
  });
  const found = (text: string) => patterns.flatMap((p) => [...text.matchAll(p.re)].map((x) => ({ p, at: x.index ?? 0 }))).sort((a, b) => a.at - b.at);
  const out = new Map<string, string>();
  for (const line of lines) {
    if (NOT_A_RESULT.test(line) || NEAR_MISS.test(line)) continue;
    const f = line.match(FINISHER);
    if (!f || f.index === undefined) continue;
    let who: (typeof patterns)[number] | undefined;
    const passive = line.match(PASSIVE);
    if (passive && passive.index !== undefined) {
      who = found(line.slice(passive.index + passive[0].length))[0]?.p;
    } else {
      const before = line.slice(0, f.index);
      const starts = [0, ...[...before.matchAll(CLAUSE)].map((c) => (c.index ?? 0) + c[0].length)];
      const named = found(before.slice(starts[starts.length - 1]));
      who = (winner === null ? named : named.filter((n) => n.p.side === winner))[0]?.p;
    }
    if (who && (winner === null || who.side === winner)) out.set(who.o.id, line);
  }
  return out;
}

// ── main ────────────────────────────────────────────────────────────────────────────────────
export function parseResults(text: string, questions: ParsableQuestion[], matches: ParsableMatch[], opts: ParseOptions = {}): ParsedAnswer[] {
  const lines = splitSentences(text).filter((l) => !aboutAnotherShow(l, opts.showDate));
  const units = unitsOf(lines);
  const year = opts.showDate ? new Date(opts.showDate).getUTCFullYear() : null;
  const out: ParsedAnswer[] = [];
  const mByKey = new Map(matches.map((m) => [m.key, m]));
  const readings = new Map<string, MatchReading>();
  const declared = declaredWinners(lines, matches.filter((mm) => mm.stipulation !== 'rumble'));
  const reading = (m: ParsableMatch) => {
    if (!readings.has(m.key)) readings.set(m.key, readMatch(units, m, declared.get(m.key) ?? []));
    return readings.get(m.key)!;
  };
  const pick = (q: ParsableQuestion, key: string) => q.options.find((o) => o.key === key);

  for (const q of questions) {
    if (q.kind === 'mitb_cash_in' || q.kind === 'mitb_cash_in_success') {
      const r = readCashIn(lines, q);
      if (r) out.push(r);
      continue;
    }
    const m = q.matchKey ? mByKey.get(q.matchKey) : undefined;
    if (!m) continue;

    if (m.stipulation !== 'rumble' && ['first_eliminated', 'most_eliminations', 'iron_man', 'sole_survivor'].includes(q.kind)) {
      let r: ParsedAnswer | null = null;
      if (q.kind === 'first_eliminated') {
        r = rumblePhrase(lines, q, /\b(?:was|were|became) the first (?:one |person |superstar |competitor |entrant )?(?:to be |to get )?eliminated|\bwas eliminated first/g, false, /\bfirst (?:eliminated|elimination|out)\s*(?:was|went to|[:–-])\s*/g);
        if (!r) {
          const order = eliminationOrder(lines, q);
          if (order.length) r = { questionId: q.id, answer: [order[0].opt.id], evidence: order[0].line };
        }
      } else if (q.kind === 'most_eliminations') r = rumblePhrase(lines, q, /\b(?:had|recorded|finished with|led with|tied for|scored) (?:the )?most eliminations/g, true, /\bmost eliminations\s*(?:\(\d+\))?\s*[:–-]\s*/g);
      else if (q.kind === 'iron_man') r = rumblePhrase(lines, q, /\b(?:lasted (?:the )?longest|was in the match the longest)/g);
      else if (q.kind === 'sole_survivor') {
        const rd = reading(m);
        const winnerNames = typeof rd.winner === 'number' ? m.sides[rd.winner].names : null;
        r = soleSurvivor(lines, q, winnerNames);
      }
      if (r) out.push(r);
      continue;
    }

    if (m.stipulation === 'rumble') {
      let r: ParsedAnswer | null = null;
      if (q.kind === 'winner') r = rumbleWinner(lines, q, m, year);
      else if (q.kind === 'first_eliminated') r = rumblePhrase(lines, q, /\b(?:was|were|became) the first (?:one |person |superstar |competitor |entrant )?(?:to be |to get )?eliminated|\bwas eliminated first/g, false, /\bfirst (?:eliminated|elimination|out)\s*[:–-]\s*/g);
      else if (q.kind === 'iron_man') r = rumblePhrase(lines, q, /\b(?:lasted (?:the )?longest|was in the match the longest|had the longest (?:run|time|stint))/g, false, /\b(?:iron (?:man|woman)|longest (?:time|run|lasting)(?: in the match)?)\s*[:–-]\s*/g);
      else if (q.kind === 'most_eliminations') r = rumblePhrase(lines, q, /\b(?:had|recorded|finished with|led with|tied for|scored) (?:the )?most eliminations/g, true, /\bmost eliminations\s*(?:\(\d+\))?\s*[:–-]\s*/g);
      else if (q.kind === 'entrant_1') r = rumbleEntrant(lines, q, 1);
      else if (q.kind === 'entrant_30') r = rumbleEntrant(lines, q, 30);
      if (r) out.push(r);
      continue;
    }

    const rd = reading(m);
    if (q.kind === 'winner' || q.kind === 'first_eliminated') {
      if (q.kind === 'first_eliminated') continue; // elimination order isn't read automatically
      if (rd.winner === null) continue;
      if (rd.winner === 'unknown') { out.push({ questionId: q.id, answer: null, evidence: rd.winnerEvidence }); continue; }
      if (rd.winner === 'none') {
        const nw = pick(q, 'no-winner');
        out.push({ questionId: q.id, answer: nw ? [nw.id] : null, evidence: rd.winnerEvidence });
        continue;
      }
      const o = q.options.find((x) => x.label === m.sides[rd.winner as number].label);
      out.push({ questionId: q.id, answer: o ? [o.id] : null, evidence: rd.winnerEvidence });
    } else if (q.kind === 'finish') {
      if (rd.winner === 'none') {
        const nc = pick(q, 'nc');
        out.push({ questionId: q.id, answer: nc ? [nc.id] : null, evidence: rd.winnerEvidence });
        continue;
      }
      if (rd.finish === null) continue;
      const o = rd.finish === 'unknown' ? undefined : pick(q, rd.finish);
      out.push({ questionId: q.id, answer: o ? [o.id] : null, evidence: rd.finishEvidence });
    } else if (q.kind === 'title_change') {
      if (rd.title === null) continue;
      const o = rd.title === 'unknown' ? undefined : pick(q, rd.title);
      out.push({ questionId: q.id, answer: o ? [o.id] : null, evidence: rd.titleEvidence });
    } else if (q.kind === 'fall') {
      if (rd.winner === 'none' || rd.finish === 'dq' || rd.finish === 'nc' || rd.finish === 'other') {
        if (rd.winner !== null || rd.finish) out.push({ questionId: q.id, answer: 'void', evidence: rd.winnerEvidence || rd.finishEvidence });
        continue;
      }
      const scorers = new Map<string, string>();
      for (const u of rd.units) {
        const mm = u.text.match(/(.+?)\b(pinned|pins|submitted|submits|forced|made|to score the pin(?:fall)?)\b/i);
        if (!mm || NEAR_MISS.test(u.text) || PASSIVE.test(u.text)) continue;
        const onSide = (o: { label: string }) => typeof rd.winner !== 'number' || m.sides[rd.winner].names.some((n) => n.toLowerCase() === o.label.toLowerCase());
        const named = q.options.filter((o) => has(mm[1], o.label) && onSide(o));
        if (!named.length) continue;
        const last = named.sort((a, b) => norm(mm[1]).lastIndexOf(norm(b.label)) - norm(mm[1]).lastIndexOf(norm(a.label)))[0];
        scorers.set(last.id, u.line);
      }
      // the winners are one group name ("The 946"): whoever pinned, it was one of them
      if (!scorers.size && typeof rd.winner === 'number' && m.sides[rd.winner].names.length === 1 && (rd.finish === 'pinfall' || rd.finish === 'submission')) {
        const o = q.options.find((x) => x.label === m.sides[rd.winner as number].names[0]);
        if (o) scorers.set(o.id, rd.winnerEvidence);
      }
      // write-ups often tell the finish as a story: "…and Green delivers the Unprettier to Stratton for the win"
      if (!scorers.size) for (const [id, line] of storyScorers(lines, q, m, typeof rd.winner === 'number' ? rd.winner : null)) scorers.set(id, line);
      if (scorers.size === 1) {
        const [[id, line]] = [...scorers.entries()];
        out.push({ questionId: q.id, answer: [id], evidence: line });
      } else if (scorers.size > 1) {
        out.push({ questionId: q.id, answer: null, evidence: [...scorers.values()].join(' ⟂ ') });
      }
    }
  }
  return out;
}
