/**
 * The scoring engine. A pure function of (questions, final answers, picks, membership) → points.
 * Scores are never edited by hand: re-running this after a correction always gives the right totals.
 */
import { LOCK_MIN_PENALTY } from './types.ts';

export interface ScoringOption {
  id: string;
  points: number;
  lockPenalty: number;
}

export interface ScoringQuestion {
  id: string;
  status: 'settled' | 'void';
  correctOptionIds: string[];
  options: ScoringOption[];
  lockable: boolean;
  /** ISO time picks closed for this question */
  locksAt: string;
  /** ISO time picks opened (futures early-call bonus) */
  opensAt?: string | null;
  earlyBonus?: boolean;
}

export interface ScoringPick {
  userId: string;
  questionId: string;
  optionId: string;
  isLock: boolean;
  /** ISO time the current pick was made (changing a pick resets it) */
  pickedAt: string;
}

export interface Member {
  userId: string;
  joinedAt: string;
  leftAt?: string | null;
}

export interface PickScore {
  questionId: string;
  optionId: string;
  correct: boolean;
  isLock: boolean;
  void: boolean;
  /** share of the comparison pool that made this pick (0–1) */
  share: number;
  boldMultiplier: number;
  earlyMultiplier: number;
  points: number;
}

export interface UserScore {
  userId: string;
  points: number;
  correct: number;
  /** correct picks that ≤25% of the pool made */
  boldCorrect: number;
  /** earliest pick time — final tie-break */
  firstPickAt: string;
  picks: PickScore[];
}

/** Groups smaller than this compare against everyone's picks instead of the group's. */
export const MIN_GROUP_FOR_GROUP_SHARE = 3;
/** Groups at least this big award the "only one who called it" bonus. */
export const MIN_GROUP_FOR_SOLE_BONUS = 4;
export const SOLE_CALLER_MULTIPLIER = 3;
export const MAX_BOLD_MULTIPLIER = 3;
/** A right Lock is ×2, rising to ×3 the fewer people made that pick. */
export const MAX_LOCK_MULTIPLIER = 3;
/** No single pick is worth more than ×5 its base points — a blinder can win a week, not a season. */
export const MAX_PICK_MULTIPLIER = 5;
export const BOLD_SHARE_THRESHOLD = 0.25;
export const MAX_EARLY_BONUS = 0.5;

function isMemberAt(m: Member, at: string): boolean {
  const t = Date.parse(at);
  return Date.parse(m.joinedAt) <= t && (!m.leftAt || Date.parse(m.leftAt) > t);
}

/**
 * Bold Call multiplier from the share of the pool that made the (correct) pick.
 * Roughly "pays the odds" so a long shot that lands makes up for the ones that didn't:
 *   75%+ picked it → ×1 · 50% → ×1.67 · 25% → ×2.5 · 10% or fewer → ×3 (the cap).
 * It stops at ×3, so the safe pick is still the best bet on average and scores stay close.
 */
export function boldMultiplier(share: number, sole: boolean): number {
  if (sole) return SOLE_CALLER_MULTIPLIER;
  return Math.round(Math.min(MAX_BOLD_MULTIPLIER, Math.max(1, 1.25 / (share + 0.25))) * 100) / 100;
}

/** Lock multiplier for a right Lock: ×2 when half or more made the pick, up to ×3 when hardly anyone did. */
export function lockMultiplier(share: number): number {
  return Math.round(Math.min(MAX_LOCK_MULTIPLIER, 2 + Math.max(0, 0.5 - share) * 2) * 100) / 100;
}

/** Futures: up to +50% for picks made as soon as the question opened, falling to 0 at lock. */
export function earlyMultiplier(q: Pick<ScoringQuestion, 'earlyBonus' | 'opensAt' | 'locksAt'>, pickedAt: string): number {
  if (!q.earlyBonus || !q.opensAt) return 1;
  const open = Date.parse(q.opensAt);
  const lock = Date.parse(q.locksAt);
  if (!(lock > open)) return 1;
  const frac = Math.max(0, Math.min(1, (lock - Date.parse(pickedAt)) / (lock - open)));
  return 1 + MAX_EARLY_BONUS * frac;
}

export interface ScoreCardInput {
  questions: ScoringQuestion[];
  /** every pick on the card, from everyone (used for the global share) */
  allPicks: ScoringPick[];
  /** group members, or null for the global league */
  members: Member[] | null;
}

/**
 * Score one card for one league (a group, or global when members is null).
 * Throws if a question is not resolved — a card is only scored once every question is settled or void.
 */
export function scoreCard({ questions, allPicks, members }: ScoreCardInput): UserScore[] {
  const qById = new Map(questions.map((q) => [q.id, q]));
  for (const q of questions) {
    if (q.status !== 'settled' && q.status !== 'void') throw new Error(`question ${q.id} is not resolved`);
    if (q.status === 'settled') {
      if (q.correctOptionIds.length === 0) throw new Error(`question ${q.id} is settled without an answer`);
      for (const id of q.correctOptionIds) {
        if (!q.options.some((o) => o.id === id)) throw new Error(`question ${q.id} has an answer that is not one of its options`);
      }
    }
  }

  // only picks on this card, on real options, one per user per question (latest wins)
  const latest = new Map<string, ScoringPick>();
  for (const p of allPicks) {
    const q = qById.get(p.questionId);
    if (!q || !q.options.some((o) => o.id === p.optionId)) continue;
    if (Date.parse(p.pickedAt) >= Date.parse(q.locksAt)) continue; // after lock: never counts
    const k = `${p.userId}|${p.questionId}`;
    const prev = latest.get(k);
    if (!prev || Date.parse(p.pickedAt) >= Date.parse(prev.pickedAt)) latest.set(k, p);
  }
  const picks = [...latest.values()];

  // one Lock per user per card: if more than one slipped through, only the earliest counts
  const lockFor = new Map<string, ScoringPick>();
  for (const p of picks) {
    if (!p.isLock || !qById.get(p.questionId)!.lockable) continue;
    const prev = lockFor.get(p.userId);
    if (!prev || Date.parse(p.pickedAt) < Date.parse(prev.pickedAt)) lockFor.set(p.userId, p);
  }

  const leagueUsers = (q: ScoringQuestion): Set<string> | null =>
    members ? new Set(members.filter((m) => isMemberAt(m, q.locksAt)).map((m) => m.userId)) : null;

  const results = new Map<string, UserScore>();
  for (const q of questions) {
    const inLeague = leagueUsers(q);
    const qPicks = picks.filter((p) => p.questionId === q.id);
    const leaguePicks = inLeague ? qPicks.filter((p) => inLeague.has(p.userId)) : qPicks;
    const groupSized = !inLeague || leaguePicks.length >= MIN_GROUP_FOR_GROUP_SHARE;
    const pool = groupSized ? leaguePicks : qPicks; // tiny groups compare against everyone
    const countFor = (optionId: string) => pool.filter((p) => p.optionId === optionId).length;

    for (const p of leaguePicks) {
      const option = q.options.find((o) => o.id === p.optionId)!;
      const isLock = lockFor.get(p.userId) === p;
      const share = pool.length ? countFor(p.optionId) / pool.length : 1;
      let score: PickScore;
      if (q.status === 'void') {
        score = { questionId: q.id, optionId: p.optionId, correct: false, isLock, void: true, share, boldMultiplier: 1, earlyMultiplier: 1, points: 0 };
      } else {
        const correct = q.correctOptionIds.includes(p.optionId);
        const sole = !!inLeague && groupSized && pool.length >= MIN_GROUP_FOR_SOLE_BONUS && correct && countFor(p.optionId) === 1;
        const bold = correct ? boldMultiplier(share, sole) : 1;
        const early = correct ? earlyMultiplier(q, p.pickedAt) : 1;
        const lock = isLock && correct ? lockMultiplier(share) : 1;
        let points = correct ? Math.round(option.points * Math.min(MAX_PICK_MULTIPLIER, bold * early * lock)) : 0;
        if (isLock && !correct) points = -Math.max(LOCK_MIN_PENALTY, option.lockPenalty ?? 0);
        score = { questionId: q.id, optionId: p.optionId, correct, isLock, void: false, share, boldMultiplier: bold, earlyMultiplier: early, points };
      }
      const u = results.get(p.userId) ?? { userId: p.userId, points: 0, correct: 0, boldCorrect: 0, firstPickAt: p.pickedAt, picks: [] };
      u.points += score.points;
      if (score.correct) u.correct += 1;
      if (score.correct && share <= BOLD_SHARE_THRESHOLD) u.boldCorrect += 1;
      if (Date.parse(p.pickedAt) < Date.parse(u.firstPickAt)) u.firstPickAt = p.pickedAt;
      u.picks.push(score);
      results.set(p.userId, u);
    }
  }
  return rankScores([...results.values()]);
}

/** Leaderboard order: points, then correct picks, then bold correct picks, then who picked first. */
export function rankScores<T extends Pick<UserScore, 'points' | 'correct' | 'boldCorrect' | 'firstPickAt'>>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      b.correct - a.correct ||
      b.boldCorrect - a.boldCorrect ||
      Date.parse(a.firstPickAt) - Date.parse(b.firstPickAt),
  );
}

/** The pick to brag about: correct, and made by the smallest share of the pool. */
export function bestReceipt(score: UserScore | undefined): PickScore | null {
  if (!score) return null;
  const correct = score.picks.filter((p) => p.correct);
  if (!correct.length) return null;
  return [...correct].sort((a, b) => a.share - b.share || b.points - a.points)[0];
}
