/**
 * Settling a show, as one pure function: results reports → each question's answer → scores for
 * the global league and every group. The Edge Function only loads data and writes the output.
 * Nothing is published until EVERY question is settled or void and the cool-down has passed.
 */
import { LONE_SOURCE_MS, ONE_SOURCE_GRACE_MS, latestBySource, resolveQuestion, type ResultReport } from './consensus.ts';
import { deriveAnswer, type KnownAnswer } from './derive.ts';
import { canSettle } from './lock.ts';
import { scoreCard, type Member, type ScoringPick, type UserScore } from './scoring.ts';

export interface SettleQuestion {
  id: string;
  key: string;
  lockable: boolean;
  adminConfirmOnly: boolean;
  multiCorrect: boolean;
  earlyBonus: boolean;
  derived: 'title_changes_count' | 'any_dq' | 'mirror' | null;
  mirrorOf: string | null;
  /** already voided by a card change after lock */
  status: 'open' | 'settled' | 'void';
  voidReason?: string | null;
  /** last moment a pick on it counts (late picks, see late.ts); the card's lock if not set */
  closesAt?: string;
}

export interface SettleOption {
  id: string;
  questionId: string;
  key: string;
  label: string;
  points: number;
  lockPenalty: number;
  isCatchAll: boolean;
}

export interface SettleInput {
  show: { id: string; locksAt: string; opensAt: string | null; endsAt: string; startsAt?: string };
  questions: SettleQuestion[];
  options: SettleOption[];
  reports: ResultReport[];
  /** answers of questions on other shows that futures mirror, by question id */
  mirrored: Map<string, KnownAnswer>;
  picks: ScoringPick[];
  groups: { groupId: string; members: Member[] }[];
  now: Date;
  force?: boolean;
  /** the 12-hour give-up counts from here (the scheduled end), even when the show finished early */
  giveUpFrom?: string;
}

export interface QuestionOutcome {
  id: string;
  key: string;
  state: 'settled' | 'void' | 'waiting' | 'manual';
  correctOptionIds: string[];
  reason?: string;
  resolvedBy?: string;
  suggestion?: unknown;
}

export interface SettleOutput {
  outcomes: QuestionOutcome[];
  complete: boolean;
  /** why it can't be published yet */
  blocked: string | null;
  scores: (UserScore & { groupId: string | null })[];
}

/**
 * A question the sites still can't settle this long after the show is voided (nobody wins or
 * loses points on it) so the card always closes without a person.
 */
export const GIVE_UP_MS = 12 * 3600_000;

/** The show can't be over before this long after the bell (a late cash-in or run-in can still come). */
export const MIN_SHOW_MS = 2 * 3600_000;

/**
 * When the show actually finished: once every match on the card has its winner from the sites,
 * the time the last of those came in (never earlier than 2 hours after the bell). The cool-down
 * and the wait for a lone site run from here instead of the scheduled end, so results go out
 * soon after the main event rather than hours later. null = not finished by that measure.
 */
export function finishedAt(input: SettleInput): string | null {
  const winners = input.questions.filter((q) => q.key.endsWith(':winner') && q.status !== 'void');
  if (!winners.length || !input.show.startsAt) return null;
  const optsOf = (qid: string) => input.options.filter((o) => o.questionId === qid).map((o) => o.id);
  let last = 0;
  for (const q of winners) {
    const res = resolveQuestion({ id: q.id, optionIds: optsOf(q.id), adminConfirmOnly: q.adminConfirmOnly, multiCorrect: q.multiCorrect }, input.reports, { now: input.now, loneAfterMs: LONE_SOURCE_MS });
    if (res.state !== 'settled' && res.state !== 'void') return null;
    for (const r of latestBySource(input.reports, q.id)) if (r.answer !== null) last = Math.max(last, Date.parse(r.createdAt));
  }
  const t = Math.max(last, Date.parse(input.show.startsAt) + MIN_SHOW_MS);
  return t < Date.parse(input.show.endsAt) ? new Date(t).toISOString() : null;
}

export function settleShow(input: SettleInput): SettleOutput {
  const early = finishedAt(input);
  if (early) input = { ...input, show: { ...input.show, endsAt: early }, giveUpFrom: input.giveUpFrom ?? input.show.endsAt };
  const { questions, options, reports } = input;
  const optsOf = (qid: string) => options.filter((o) => o.questionId === qid);
  const outcomes = new Map<string, QuestionOutcome>();
  const late = input.now.getTime() >= Date.parse(input.giveUpFrom ?? input.show.endsAt) + GIVE_UP_MS;
  const giveUp = (o: QuestionOutcome): QuestionOutcome =>
    late && (o.state === 'waiting' || o.state === 'manual') ? { ...o, state: 'void', correctOptionIds: [], reason: `No clear result from the sites 12 hours after the show (${o.reason ?? 'no result'})`, resolvedBy: 'sources' } : o;

  // 1. Questions answered from sources (or by an admin).
  for (const q of questions) {
    if (q.status === 'void') {
      outcomes.set(q.id, { id: q.id, key: q.key, state: 'void', correctOptionIds: [], reason: q.voidReason ?? 'Voided', resolvedBy: 'card-change' });
      continue;
    }
    const hasAdmin = reports.some((r) => r.questionId === q.id && r.isAdmin && r.answer !== null);
    if (q.derived && !hasAdmin) continue; // handled below
    const res = resolveQuestion({ id: q.id, optionIds: optsOf(q.id).map((o) => o.id), adminConfirmOnly: q.adminConfirmOnly, multiCorrect: q.multiCorrect }, reports, { now: input.now, loneAfterMs: LONE_SOURCE_MS, oneSourceFrom: new Date(Date.parse(input.show.endsAt) + (input.force ? 0 : early ? 15 * 60_000 : ONE_SOURCE_GRACE_MS)) });
    outcomes.set(q.id, giveUp(toOutcome(q, res)));
  }

  // 2. Derived questions, from the answers above.
  const known = new Map<string, KnownAnswer>();
  for (const q of questions) {
    const o = outcomes.get(q.id);
    if (!o) continue;
    const opts = optsOf(q.id);
    known.set(q.key, {
      state: o.state === 'settled' ? 'settled' : o.state === 'void' ? 'void' : 'waiting',
      correctKeys: o.correctOptionIds.map((id) => opts.find((x) => x.id === id)!.key),
      correctLabels: o.correctOptionIds.map((id) => opts.find((x) => x.id === id)!.label),
    });
  }
  for (const [id, a] of input.mirrored) known.set(`id:${id}`, a);

  for (const q of questions) {
    if (outcomes.has(q.id) || !q.derived) continue;
    const opts = optsOf(q.id);
    const d = deriveAnswer({ key: q.key, derived: q.derived, mirrorOf: q.mirrorOf ? `id:${q.mirrorOf}` : null, options: opts }, known);
    if (d.state === 'settled') {
      outcomes.set(q.id, { id: q.id, key: q.key, state: 'settled', correctOptionIds: d.correctKeys.map((k) => opts.find((o) => o.key === k)!.id).sort(), resolvedBy: 'derived' });
    } else if (d.state === 'void') {
      outcomes.set(q.id, { id: q.id, key: q.key, state: 'void', correctOptionIds: [], reason: 'The event it depends on was voided', resolvedBy: 'derived' });
    } else {
      outcomes.set(q.id, giveUp({ id: q.id, key: q.key, state: 'waiting', correctOptionIds: [], reason: d.reason }));
    }
  }

  const list = questions.map((q) => outcomes.get(q.id)!);
  const unresolved = list.filter((o) => o.state === 'waiting' || o.state === 'manual');
  let blocked: string | null = null;
  if (unresolved.length) blocked = `${unresolved.length} question(s) still need a result`;
  else if (!canSettle(input.show.endsAt, input.now, input.force)) blocked = 'Cooling down after the show (results can still change)';
  if (blocked) return { outcomes: list, complete: false, blocked, scores: [] };

  // 3. Score every league from the same answers.
  const scoringQuestions = questions.map((q) => {
    const o = outcomes.get(q.id)!;
    return {
      id: q.id,
      status: o.state as 'settled' | 'void',
      correctOptionIds: o.correctOptionIds,
      options: optsOf(q.id).map((x) => ({ id: x.id, points: x.points, lockPenalty: x.lockPenalty })),
      lockable: q.lockable,
      locksAt: q.closesAt ?? input.show.locksAt,
      opensAt: input.show.opensAt,
      earlyBonus: q.earlyBonus,
    };
  });
  const scores: SettleOutput['scores'] = [];
  for (const s of scoreCard({ questions: scoringQuestions, allPicks: input.picks, members: null })) scores.push({ ...s, groupId: null });
  for (const g of input.groups) {
    for (const s of scoreCard({ questions: scoringQuestions, allPicks: input.picks, members: g.members })) scores.push({ ...s, groupId: g.groupId });
  }
  return { outcomes: list, complete: true, blocked: null, scores };
}

function toOutcome(q: SettleQuestion, res: ReturnType<typeof resolveQuestion>): QuestionOutcome {
  switch (res.state) {
    case 'settled':
      return { id: q.id, key: q.key, state: 'settled', correctOptionIds: res.correctOptionIds, resolvedBy: res.by };
    case 'void':
      return { id: q.id, key: q.key, state: 'void', correctOptionIds: [], reason: 'Did not happen', resolvedBy: res.by };
    case 'waiting':
      return { id: q.id, key: q.key, state: 'waiting', correctOptionIds: [], reason: res.reason };
    case 'manual':
      return { id: q.id, key: q.key, state: 'manual', correctOptionIds: [], reason: res.reason, suggestion: res.suggestion };
  }
}
