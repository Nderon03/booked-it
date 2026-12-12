/** Database rows → SettleInput. Shared by the settle Edge Function and the end-to-end DB test. */
import type { ResultReport } from './consensus.ts';
import type { KnownAnswer } from './derive.ts';
import type { SettleInput, SettleOutput } from './settle.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export interface SettleRows {
  show: Row;
  questions: Row[];
  options: Row[];
  reports: Row[];
  picks: Row[];
  memberships: Row[];
  mirrored: Map<string, KnownAnswer>;
  now: Date;
  force?: boolean;
}

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

export function settleInputFromRows(r: SettleRows): SettleInput {
  const groupIds = [...new Set(r.memberships.map((m) => m.group_id as string))];
  return {
    show: { id: r.show.id, locksAt: iso(r.show.locks_at), opensAt: r.show.opens_at ? iso(r.show.opens_at) : null, endsAt: iso(r.show.ends_at), startsAt: r.show.starts_at ? iso(r.show.starts_at) : undefined },
    questions: r.questions.map((q) => ({
      id: q.id,
      key: q.key,
      lockable: q.lockable,
      adminConfirmOnly: q.admin_confirm_only,
      multiCorrect: q.multi_correct,
      earlyBonus: q.early_bonus,
      derived: q.derived,
      mirrorOf: q.mirror_of,
      // only card-change voids are sticky; everything else is re-decided from the reports every time
      status: q.status === 'void' && q.resolved_by === 'card-change' ? 'void' : 'open',
      voidReason: q.void_reason,
    })),
    options: r.options.map((o) => ({ id: o.id, questionId: o.question_id, key: o.key, label: o.label, points: o.points, lockPenalty: o.lock_penalty, isCatchAll: o.is_catch_all })),
    reports: r.reports.map((x): ResultReport => ({ questionId: x.question_id, source: x.source, answer: x.answer, evidence: x.evidence, isAdmin: x.is_admin, createdAt: iso(x.created_at) })),
    mirrored: r.mirrored,
    picks: r.picks.map((p) => ({ userId: p.user_id, questionId: p.question_id, optionId: p.option_id, isLock: p.is_lock, pickedAt: iso(p.picked_at) })),
    groups: groupIds.map((g) => ({
      groupId: g,
      members: r.memberships.filter((m) => m.group_id === g).map((m) => ({ userId: m.user_id, joinedAt: iso(m.joined_at), leftAt: m.left_at ? iso(m.left_at) : null })),
    })),
    now: r.now,
    force: r.force,
  };
}

/** The JSON apply_settlement() expects. */
export function settlementPayload(out: SettleOutput) {
  return {
    questions: out.outcomes.map((o) => ({ id: o.id, status: o.state, correct_option_ids: o.correctOptionIds, void_reason: o.state === 'void' ? o.reason ?? null : null, resolved_by: o.resolvedBy ?? null })),
    scores: out.scores.map((s) => ({ group_id: s.groupId, user_id: s.userId, points: s.points, correct: s.correct, bold_correct: s.boldCorrect, first_pick_at: s.firstPickAt, breakdown: s.picks })),
  };
}
