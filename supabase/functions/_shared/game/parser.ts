/**
 * Reads a results article (plain text) and turns it into answers for the card's questions.
 * Deliberately simple and deterministic — no AI. It only ever answers with one of the question's
 * own options, keeps the exact sentence it used as evidence, and says "unknown" when a sentence is
 * ambiguous. If it can't find the match at all it says nothing, so the question just waits.
 *
 * One source's answers are never enough on their own: consensus.ts needs two sources to agree.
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
  matchKey?: string | null;
  options: ParsableOption[];
}

export interface ParsableMatch {
  key: string;
  /** e.g. "Men's Royal Rumble" — a battle-royal winner line must mention it */
  name?: string | null;
  stipulation?: string | null;
  /** every name that identifies the match: sides' labels and wrestlers' names */
  sides: { label: string; names: string[] }[];
}

export interface ParsedAnswer {
  questionId: string;
  answer: ReportAnswer;
  evidence: string;
}

const norm = (s: string) => ` ${slug(s).replace(/-/g, ' ')} `;
const has = (line: string, name: string) => name.trim().length > 1 && norm(line).includes(norm(name));

const NO_RESULT = /no contest|\bdraw\b|double count[- ]?out|time limit/i;
const WIN_VERB = /\b(def\.?|defeat(?:s|ed)?|beat|beats|pinned|pins|submitted|submits|over|retain(?:s|ed)?|won|wins)\b/i;

const ABBREVIATIONS = /\b(def|vs|v|no|st|jr|sr|mr|ms|dr)\./gi;

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .replace(ABBREVIATIONS, '$1\u0000') // "def." and "vs." are not sentence ends
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z#])/)
    .map((s) => s.replace(/\u0000/g, '.').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** The line describing a match: mentions at least two of its sides (or, for a Rumble, the event name). */
function findMatchLine(lines: string[], m: ParsableMatch): string | null {
  const hits = lines.filter((l) => m.sides.filter((s) => [s.label, ...s.names].some((n) => has(l, n))).length >= Math.min(2, m.sides.length));
  // a line with a result verb beats a line that only names the match
  return hits.find((l) => WIN_VERB.test(l) || NO_RESULT.test(l)) ?? null;
}

function sideIndexAt(line: string, side: { label: string; names: string[] }): number {
  const l = norm(line);
  const idx = [side.label, ...side.names].map((n) => l.indexOf(norm(n))).filter((i) => i >= 0);
  return idx.length ? Math.min(...idx) : -1;
}

function winnerFromLine(line: string, m: ParsableMatch): number | 'unknown' {
  const verb = norm(line).search(/ (def|defeat|defeats|defeated|beat|beats|pinned|pins|submitted|submits|over|retains|retained|retain) /);
  if (verb < 0) return 'unknown';
  // the winner is the side named closest before the result verb
  let best = -1;
  let bestPos = -1;
  m.sides.forEach((s, i) => {
    const pos = sideIndexAt(line, s);
    if (pos >= 0 && pos < verb && pos > bestPos) {
      best = i;
      bestPos = pos;
    }
  });
  return best >= 0 ? best : 'unknown';
}

function finishFromLine(line: string): string | 'unknown' | null {
  const l = line.toLowerCase();
  const found: string[] = [];
  if (/no contest|\bdraw\b|double count[- ]?out|time limit/.test(l)) found.push('nc');
  else if (/disqualif|\bdq\b|count[- ]?out|countout/.test(l)) found.push('dq');
  if (/submission|submitted|submits|tap(?:s|ped)? out|made .* tap/.test(l)) found.push('submission');
  if (/pinfall|\bpin(?:s|ned)?\b|three count|1-2-3|roll[- ]?up/.test(l)) found.push('pinfall');
  if (/escap(?:e|ed|es)/.test(l)) found.push('escape');
  if (found.length === 0) return null;
  return found.length === 1 ? found[0] : 'unknown';
}

const pick = (q: ParsableQuestion, key: string) => q.options.find((o) => o.key === key);

/** "X was the first eliminated", "X lasted the longest" — exactly one option name on a line with the phrase. */
function personByPhrase(lines: string[], q: ParsableQuestion, phrase: RegExp): ParsedAnswer | null {
  const people = q.options.filter((o) => !o.isCatchAll);
  for (const line of lines.filter((l) => phrase.test(l))) {
    const named = people.filter((o) => has(line, o.label));
    if (named.length === 1) return { questionId: q.id, answer: [named[0].id], evidence: line };
    if (named.length > 1 && q.kind !== 'most_eliminations') return { questionId: q.id, answer: null, evidence: line };
    if (named.length > 1) return { questionId: q.id, answer: named.map((o) => o.id), evidence: line };
  }
  return null;
}

export function parseResults(text: string, questions: ParsableQuestion[], matches: ParsableMatch[]): ParsedAnswer[] {
  const lines = splitSentences(text);
  const out: ParsedAnswer[] = [];
  const mByKey = new Map(matches.map((m) => [m.key, m]));

  for (const q of questions) {
    const m = q.matchKey ? mByKey.get(q.matchKey) : undefined;

    if (q.kind === 'first_eliminated') {
      const r = personByPhrase(lines, q, /first (?:to be |one )?eliminated|eliminated first/i);
      if (r) out.push(r);
      continue;
    }
    if (q.kind === 'iron_man') {
      const r = personByPhrase(lines, q, /lasted (?:the )?longest|longest (?:time|tenure)|iron (?:man|woman)/i);
      if (r) out.push(r);
      continue;
    }
    if (q.kind === 'most_eliminations') {
      const r = personByPhrase(lines, q, /most eliminations/i);
      if (r) out.push(r);
      continue;
    }
    if (q.kind === 'entrant_1' || q.kind === 'entrant_30') {
      const n = q.kind === 'entrant_1' ? '1' : '30';
      const r = personByPhrase(lines, q, new RegExp(`(?:#|number |no\\. ?)${n}\\b(?!\\d)[^.]*ente?r|ente?r[^.]*(?:#|number |no\\. ?)${n}\\b(?!\\d)`, 'i'));
      if (r) out.push(r);
      continue;
    }
    if (!m) continue;

    if (q.kind === 'winner' && m.stipulation === 'rumble') {
      // "X wins the Men's Royal Rumble" — the line must name this Rumble, so another match's winner can't leak in
      const label = m.name ?? 'Royal Rumble';
      const line = lines.find((l) => has(l, label) && /\b(won|wins|winner)\b/i.test(l));
      if (!line) continue;
      const people = q.options.filter((o) => !o.isCatchAll);
      const named = people.filter((o) => has(line, o.label));
      const verbAt = norm(line).search(/ (won|wins|winner) /);
      // the winner is the person named closest before "won"; if nobody is, accept only a single name
      const beforeVerb = named.filter((o) => norm(line).indexOf(norm(o.label)) < verbAt);
      const winner = beforeVerb.length
        ? beforeVerb.sort((a, b) => norm(line).indexOf(norm(b.label)) - norm(line).indexOf(norm(a.label)))[0]
        : named.length === 1 ? named[0] : null;
      out.push({ questionId: q.id, answer: winner ? [winner.id] : null, evidence: line });
      continue;
    }

    const line = findMatchLine(lines, m);
    if (!line) continue;

    if (/no contest|\bdraw\b|double count[- ]?out|time limit/i.test(line) && (q.kind === 'winner' || q.kind === 'title_change' || q.kind === 'fall')) {
      if (q.kind === 'winner') {
        const nw = pick(q, 'no-winner');
        out.push({ questionId: q.id, answer: nw ? [nw.id] : null, evidence: line });
      } else if (q.kind === 'title_change') {
        out.push({ questionId: q.id, answer: [pick(q, 'no')!.id], evidence: line });
      } else {
        out.push({ questionId: q.id, answer: 'void', evidence: line });
      }
      continue;
    }

    if (q.kind === 'winner') {
      const w = winnerFromLine(line, m);
      if (w === 'unknown') out.push({ questionId: q.id, answer: null, evidence: line });
      else {
        const o = q.options.find((x) => x.label === m.sides[w].label);
        out.push({ questionId: q.id, answer: o ? [o.id] : null, evidence: line });
      }
    } else if (q.kind === 'finish') {
      const f = finishFromLine(line);
      if (f === null) continue; // the line doesn't say how — wait for a better source
      const o = f === 'unknown' ? undefined : pick(q, f);
      out.push({ questionId: q.id, answer: o ? [o.id] : null, evidence: line });
    } else if (q.kind === 'title_change') {
      const l = line.toLowerCase();
      const retain = /retain/.test(l);
      const change = /new champion|to win the|to become|captur|wins? the .*(title|championship)|won the .*(title|championship)/.test(l);
      if (retain === change) out.push({ questionId: q.id, answer: null, evidence: line });
      else out.push({ questionId: q.id, answer: [pick(q, retain ? 'no' : 'yes')!.id], evidence: line });
    } else if (q.kind === 'fall') {
      if (/disqualif|\bdq\b|count[- ]?out/i.test(line)) {
        out.push({ questionId: q.id, answer: 'void', evidence: line });
        continue;
      }
      const m2 = line.match(/(.+?)\b(pinned|pins|submitted|submits|forced|made)\b/i);
      if (!m2) continue;
      const before = m2[1];
      const named = q.options.filter((o) => has(before, o.label));
      // the last name before "pinned" is the one who scored it
      if (named.length === 0) continue;
      const last = named.sort((a, b) => norm(before).lastIndexOf(norm(b.label)) - norm(before).lastIndexOf(norm(a.label)))[0];
      out.push({ questionId: q.id, answer: [last.id], evidence: line });
    }
  }
  return out;
}
