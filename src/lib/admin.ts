/** Admin card sync: regenerate questions from the announced matches, then apply the safe plan. */
import { supabase } from './supabase';
import { q } from './api';
import { showQuestions } from '@game/templates.ts';
import { planCardUpdate, type PlanAction } from '@game/cardPlan.ts';
import { specFromRows } from '@game/cardSpec.ts';
import type { QuestionDef } from '@game/types.ts';
import type { MatchRow, QuestionRow, Show, StorylineRow } from './types';

export interface SyncSummary {
  inserted: number;
  replaced: number;
  voided: number;
  deleted: number;
  kept: number;
  picksCleared: number;
}

export async function syncCard(showId: string): Promise<SyncSummary> {
  const show = await q<Show>(supabase.from('shows').select('*').eq('id', showId).single());
  const matches = await q<MatchRow[]>(supabase.from('matches').select('*').eq('show_id', showId).order('sort'));
  const storyline = await q<StorylineRow[]>(supabase.from('storyline').select('*').eq('active', true));
  const existing = await q<QuestionRow[]>(supabase.from('questions').select('*, options(*)').eq('show_id', showId));

  const generated = showQuestions(specFromRows(show.kind, matches, storyline));
  const locked = Date.parse(show.locks_at) <= Date.now();
  const plan = planCardUpdate(
    existing.map((e) => ({ id: e.id, key: e.key, status: e.status, optionLabels: [...e.options].sort((a, b) => a.sort - b.sort).map((o) => o.label) })),
    generated,
    locked,
    new Map(existing.map((e) => [e.key, e.prompt])),
  );
  const sortOf = new Map(generated.map((g, i) => [g.key, i]));
  const summary: SyncSummary = { inserted: 0, replaced: 0, voided: 0, deleted: 0, kept: 0, picksCleared: 0 };

  for (const a of plan) await apply(showId, a, sortOf, summary);
  await linkFutures(show, matches);
  return summary;
}

async function apply(showId: string, a: PlanAction, sortOf: Map<string, number>, s: SyncSummary) {
  switch (a.type) {
    case 'keep':
      s.kept++;
      await q(supabase.from('questions').update({ sort: sortOf.get(a.key) ?? 0, ...(a.updatePrompt ? { prompt: a.updatePrompt } : {}) }).eq('id', a.id));
      return;
    case 'insert':
      s.inserted++;
      await insertQuestion(showId, a.def, sortOf.get(a.def.key) ?? 0);
      return;
    case 'replace': {
      s.replaced++;
      const { count } = await supabase.from('picks').select('*', { count: 'exact', head: true }).eq('question_id', a.id);
      s.picksCleared += count ?? 0;
      await q(supabase.from('questions').delete().eq('id', a.id));
      await insertQuestion(showId, a.def, sortOf.get(a.def.key) ?? 0);
      return;
    }
    case 'void':
      s.voided++;
      await q(supabase.from('questions').update({ status: 'void', void_reason: a.reason, resolved_by: 'card-change', correct_option_ids: [] }).eq('id', a.id));
      return;
    case 'delete':
      s.deleted++;
      await q(supabase.from('questions').delete().eq('id', a.id));
      return;
  }
}

async function insertQuestion(showId: string, d: QuestionDef, sort: number) {
  const row = await q<{ id: string }>(
    supabase
      .from('questions')
      .insert({
        show_id: showId, key: d.key, match_key: d.matchKey ?? null, kind: d.kind, prompt: d.prompt, sort,
        lockable: d.lockable, admin_confirm_only: d.adminConfirmOnly, multi_correct: !!d.multiCorrect,
        early_bonus: !!d.earlyBonus, derived: d.derived ?? null,
      })
      .select('id')
      .single(),
  );
  await q(supabase.from('options').insert(d.options.map((o, i) => ({ question_id: row.id, key: o.key, label: o.label, points: o.points, lock_penalty: o.lockPenalty, is_catch_all: !!o.isCatchAll, sort: i }))));
}

/** Futures settle from a question on the event's card: point mirror_of at it once that card exists. */
async function linkFutures(show: Show, matches: MatchRow[]) {
  if (show.kind !== 'futures') return;
  for (const m of matches) {
    if (!m.mirror_show_id || !m.mirror_question_key) continue;
    const { data: target } = await supabase.from('questions').select('id').eq('show_id', m.mirror_show_id).eq('key', m.mirror_question_key).maybeSingle();
    await q(supabase.from('questions').update({ mirror_of: target?.id ?? null }).eq('show_id', show.id).eq('key', `futures:${m.key}`));
  }
}
