/**
 * Deciding a question's answer from results reports. The rule that keeps scores honest:
 * nothing settles from a single source, from a source that is unsure, from sources that disagree,
 * or from anything that isn't one of the question's own options. Those go to a person instead.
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

export const MIN_AGREEING_SOURCES = 2;

const keyOf = (a: ReportAnswer) => (a === null ? 'unknown' : a === 'void' ? 'void' : [...a].sort().join(','));

export function resolveQuestion(q: ResolvableQuestion, reports: ResultReport[]): Resolution {
  const mine = reports.filter((r) => r.questionId === q.id);

  // 1. The latest admin decision is final.
  const admin = mine.filter((r) => r.isAdmin && r.answer !== null).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (admin) {
    if (admin.answer === 'void') return { state: 'void', by: 'admin' };
    const ids = admin.answer as string[];
    if (!validAnswer(q, ids)) return { state: 'manual', reason: 'Admin answer is not a valid option set' };
    return { state: 'settled', correctOptionIds: [...ids].sort(), by: 'admin' };
  }

  // 2. Automatic sources: latest report per source.
  const bySource = new Map<string, ResultReport>();
  for (const r of mine.filter((x) => !x.isAdmin)) {
    const prev = bySource.get(r.source);
    if (!prev || Date.parse(r.createdAt) >= Date.parse(prev.createdAt)) bySource.set(r.source, r);
  }
  const latest = [...bySource.values()];
  const suggestion = latest[0]?.answer;

  if (q.adminConfirmOnly) {
    return { state: 'manual', reason: 'This question always needs an admin to confirm it', suggestion };
  }
  if (latest.some((r) => r.answer !== null && r.answer !== 'void' && !validAnswer(q, r.answer))) {
    return { state: 'manual', reason: 'A source gave an answer that is not one of the options', suggestion };
  }
  if (latest.some((r) => r.answer === null)) {
    return { state: 'manual', reason: 'A source could not tell the result', suggestion };
  }
  const distinct = new Set(latest.map((r) => keyOf(r.answer)));
  if (distinct.size > 1) return { state: 'manual', reason: 'Sources disagree', suggestion };
  if (latest.length < MIN_AGREEING_SOURCES) {
    return { state: 'waiting', reason: latest.length ? 'Only one source so far' : 'No results yet' };
  }
  const answer = latest[0].answer;
  if (answer === 'void') return { state: 'void', by: 'sources' };
  return { state: 'settled', correctOptionIds: [...(answer as string[])].sort(), by: 'sources' };
}

function validAnswer(q: ResolvableQuestion, ids: string[]): boolean {
  if (ids.length === 0) return false;
  if (ids.length > 1 && !q.multiCorrect) return false;
  if (new Set(ids).size !== ids.length) return false;
  return ids.every((id) => q.optionIds.includes(id));
}
