/**
 * Turning a regenerated card into safe database changes.
 * Before the lock: unchanged questions keep their picks, changed ones are replaced (their picks are
 * cleared and those players are told), new ones are added, dropped ones are removed.
 * After the lock: nothing is added or replaced; a question whose match changed is voided.
 */
import type { QuestionDef } from './types.ts';

export interface ExistingQuestion {
  id: string;
  key: string;
  optionLabels: string[];
  status: 'open' | 'settled' | 'void';
}

export type PlanAction =
  | { type: 'keep'; id: string; key: string; updatePrompt?: string }
  | { type: 'insert'; def: QuestionDef }
  | { type: 'replace'; id: string; def: QuestionDef }
  | { type: 'delete'; id: string; key: string }
  | { type: 'void'; id: string; key: string; reason: string };

const sameOptions = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function planCardUpdate(existing: ExistingQuestion[], generated: QuestionDef[], locked: boolean, prompts?: Map<string, string>): PlanAction[] {
  const actions: PlanAction[] = [];
  const byKey = new Map(existing.map((e) => [e.key, e]));
  const genKeys = new Set(generated.map((g) => g.key));

  for (const def of generated) {
    const ex = byKey.get(def.key);
    const labels = def.options.map((o) => o.label);
    if (!ex) {
      if (!locked) actions.push({ type: 'insert', def });
      continue;
    }
    if (ex.status === 'void') {
      actions.push({ type: 'keep', id: ex.id, key: ex.key });
      continue;
    }
    if (sameOptions(ex.optionLabels, labels)) {
      const p = prompts?.get(ex.key);
      actions.push(p !== undefined && p !== def.prompt ? { type: 'keep', id: ex.id, key: ex.key, updatePrompt: def.prompt } : { type: 'keep', id: ex.id, key: ex.key });
    } else if (!locked) {
      actions.push({ type: 'replace', id: ex.id, def });
    } else {
      actions.push({ type: 'void', id: ex.id, key: ex.key, reason: 'The match changed after picks locked' });
    }
  }
  for (const ex of existing) {
    if (genKeys.has(ex.key) || ex.status === 'void') continue;
    actions.push(locked ? { type: 'void', id: ex.id, key: ex.key, reason: 'Removed from the card after picks locked' } : { type: 'delete', id: ex.id, key: ex.key });
  }
  return actions;
}
