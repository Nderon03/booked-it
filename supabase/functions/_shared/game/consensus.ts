/**
 * Deciding a question's answer from results reports.
 *  - An admin's latest decision is final.
 *  - Two or more sources that agree settle it.
 *  - One clear source settles it too, once the grace window has passed with nobody disagreeing
 *    (WWE.com counts straight away: it is the official word).
 *  - A source that can't tell (e.g. an unclear finish) is ignored when another source is clear.
 *  - Sources that disagree, or an answer that isn't one of the options, go to a person.
 */

/** What one source says. `void` = the match/segment did not happen. `null` = the source can't tell. */
export type ReportAnswer = string[] | 'void' | null;

export interface ResultReport {
  questionId: string;
  /** e.g. "source:results-site-a", "admin" */
  source: string;
  answer: ReportAnswer;
  /** exact text from the source that supports the answer */
  evidence?: string | null;
  /** an admin's decision — final, overrides automatic sources */
  isAdmin?: boolean;
  createdAt: string;
}

export interface ResolvableQuestion {
  id: string;
  optionIds: string[];
  adminConfirmOnly: boolean;
  multiCorrect?: boolean;
}

export type Resolution =
  | { state: 'settled'; correctOptionIds: string[]; by: 'sources' | 'admin' }
  | { state: 'void'; by: 'sources' | 'admin' }
  | { state: 'waiting'; reason: string }
  | { state: 'manual'; reason: string; suggestion?: ReportAnswer };

export interface ResolveOptions {
  now?: Date;
  /** When a lone clear source is enough (no one disagreed by then). Unset: a lone source waits. */
  oneSourceFrom?: Date;
}

export const MIN_AGREEING_SOURCES = 2;
/** After the show ends, how long a lone source waits for another site to disagree. */
export const ONE_SOURCE_GRACE_MS = 2 * 3600_000;
/** Official sources: one is enough on its own, straight away. */
export const TRUSTED_SOURCES = ['source:wwe.com'];

const keyOf = (a: ReportAnswer) => (a === null ? 'unknown' : a === 'void' ? 'void' : [...a].sort().join(','));

/** The latest report from each automatic source. */
export function latestBySource(reports: ResultReport[], questionId: string): ResultReport[] {
  const bySource = new Map<string, ResultReport>();
  for (const r of reports.filter((x) => x.questionId === questionId && !x.isAdmin)) {
    const prev = bySource.get(r.source);
    if (!prev || Date.parse(r.createdAt) >= Date.parse(prev.createdAt)) bySource.set(r.source, r);
  }
  return [...bySource.values()];
}

export function resolveQuestion(q: ResolvableQuestion, reports: ResultReport[], opts: ResolveOptions = {}): Resolution {
  const mine = reports.filter((r) => r.questionId === q.id);

  // 1. The latest admin decision is final.
  const admin = mine.filter((r) => r.isAdmin && r.answer !== null).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (admin) {
    if (admin.answer === 'void') return { state: 'void', by: 'admin' };
    const ids = admin.answer as string[];
    if (!validAnswer(q, ids)) return { state: 'manual', reason: 'Admin answer is not a valid option set' };
    return { state: 'settled', correctOptionIds: [...ids].sort(), by: 'admin' };
  }

  // 2. Automatic sources: latest report per source; the ones that could tell.
  const latest = latestBySource(reports, q.id);
  const clear = latest.filter((r) => r.answer !== null);
  const trusted = clear.find((r) => TRUSTED_SOURCES.includes(r.source));
  const suggestion = (trusted ?? clear[0] ?? latest[0])?.answer;

  if (q.adminConfirmOnly) {
    return { state: 'manual', reason: 'This question always needs an admin to confirm it', suggestion };
  }
  if (clear.some((r) => r.answer !== 'void' && !validAnswer(q, r.answer as string[]))) {
    return { state: 'manual', reason: 'A source gave an answer that is not one of the options', suggestion };
  }
  if (!clear.length) {
    return latest.length ? { state: 'manual', reason: 'No source could tell the result', suggestion } : { state: 'waiting', reason: 'No results yet' };
  }
  if (new Set(clear.map((r) => keyOf(r.answer))).size > 1) return { state: 'manual', reason: 'Sources disagree', suggestion };

  const enough =
    clear.length >= MIN_AGREEING_SOURCES ||
    !!trusted ||
    (opts.oneSourceFrom && opts.now && opts.now.getTime() >= opts.oneSourceFrom.getTime());
  if (!enough) {
    return { state: 'waiting', reason: opts.oneSourceFrom ? 'One source so far (settles soon unless another site disagrees)' : 'Only one source so far' };
  }
  const answer = clear[0].answer;
  if (answer === 'void') return { state: 'void', by: 'sources' };
  return { state: 'settled', correctOptionIds: [...(answer as string[])].sort(), by: 'sources' };
}

/**
 * After results are published: automatic sources that now say something different from the
 * published answer (a site corrected its report, or a late report disagrees). For the admin.
 */
export function contradictions(q: ResolvableQuestion & { status: string; correctOptionIds: string[] }, reports: ResultReport[]): ResultReport[] {
  if (q.status !== 'settled' && q.status !== 'void') return [];
  const published = q.status === 'void' ? 'void' : keyOf(q.correctOptionIds);
  return latestBySource(reports, q.id).filter((r) => r.answer !== null && keyOf(r.answer) !== published);
}

function validAnswer(q: ResolvableQuestion, ids: string[]): boolean {
  if (ids.length === 0) return false;
  if (ids.length > 1 && !q.multiCorrect) return false;
  if (new Set(ids).size !== ids.length) return false;
  return ids.every((id) => q.optionIds.includes(id));
}
