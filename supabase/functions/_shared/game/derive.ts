/**
 * Questions answered from other questions instead of from sources, e.g. "how many title changes?"
 * is counted from the card's own title-change answers. Nothing here guesses: if any input is
 * still unresolved, the derived question waits too.
 */
import { slug } from './templates.ts';

export interface KnownAnswer {
  state: 'settled' | 'void' | 'waiting';
  /** option keys that are correct (settled only) */
  correctKeys: string[];
  /** labels of those options (used to map a futures pick onto the event's answer) */
  correctLabels: string[];
}

export interface DerivableQuestion {
  key: string;
  derived: 'title_changes_count' | 'any_dq' | 'mirror';
  options: { key: string; label: string; isCatchAll?: boolean }[];
  /** for mirror: the key of the question it copies */
  mirrorOf?: string | null;
}

export type Derived = { state: 'settled'; correctKeys: string[] } | { state: 'void' } | { state: 'waiting'; reason: string };

export function deriveAnswer(q: DerivableQuestion, answers: Map<string, KnownAnswer>): Derived {
  if (q.derived === 'mirror') {
    const src = q.mirrorOf ? answers.get(q.mirrorOf) : undefined;
    if (!src) return { state: 'waiting', reason: 'The event this future depends on has not been settled' };
    if (src.state === 'waiting') return { state: 'waiting', reason: 'Waiting for the event result' };
    if (src.state === 'void') return { state: 'void' };
    const keys = new Set<string>();
    for (const label of src.correctLabels) {
      const match = q.options.find((o) => !o.isCatchAll && slug(o.label) === slug(label));
      const catchAll = q.options.find((o) => o.isCatchAll);
      if (match) keys.add(match.key);
      else if (catchAll) keys.add(catchAll.key);
    }
    if (!keys.size) return { state: 'waiting', reason: 'Event answer has no matching option' };
    return { state: 'settled', correctKeys: [...keys] };
  }

  const suffix = q.derived === 'title_changes_count' ? ':title_change' : ':finish';
  const inputs = [...answers.entries()].filter(([k]) => k.endsWith(suffix)).map(([, a]) => a);
  if (q.derived === 'any_dq') {
    // only finish questions that have a DQ option take part (cage/no-DQ matches can't end by DQ)
    const relevant = [...answers.entries()].filter(([k]) => k.endsWith(':finish')).map(([, a]) => a);
    if (relevant.some((a) => a.state === 'waiting')) return { state: 'waiting', reason: 'Waiting for match finishes' };
    const yes = relevant.some((a) => a.state === 'settled' && a.correctKeys.includes('dq'));
    return { state: 'settled', correctKeys: [yes ? 'yes' : 'no'] };
  }
  if (inputs.some((a) => a.state === 'waiting')) return { state: 'waiting', reason: 'Waiting for title match results' };
  const changes = inputs.filter((a) => a.state === 'settled' && a.correctKeys.includes('yes')).length;
  const key = changes >= 3 ? '3-plus' : String(changes);
  if (!q.options.some((o) => o.key === key)) return { state: 'waiting', reason: `No option for ${changes} title changes` };
  return { state: 'settled', correctKeys: [key] };
}
