import { planCardUpdate } from '../cardPlan.ts';
import { matchQuestions } from '../templates.ts';
import type { MatchDef } from '../types.ts';

const m = (b: string, extra: Partial<MatchDef> = {}): MatchDef => ({ key: 'm1', stipulation: 'standard', sides: [{ label: 'Alpha', names: ['Alpha'] }, { label: b, names: [b] }], ...extra });
const existingFrom = (defs: ReturnType<typeof matchQuestions>) => defs.map((d, i) => ({ id: `id${i}`, key: d.key, optionLabels: d.options.map((o) => o.label), status: 'open' as const }));

describe('card updates', () => {
  const original = matchQuestions(m('Bravo'));
  const existing = existingFrom(original);

  it('unchanged match keeps picks', () => {
    expect(planCardUpdate(existing, original, false).every((a) => a.type === 'keep')).toBe(true);
  });

  it('opponent replaced before lock → winner replaced (picks cleared), finish kept', () => {
    const plan = planCardUpdate(existing, matchQuestions(m('Charlie')), false);
    expect(plan.find((a) => 'id' in a && a.id === 'id0')?.type).toBe('replace');
    expect(plan.find((a) => 'id' in a && a.id === 'id1')?.type).toBe('keep');
  });

  it('opponent replaced after lock → winner voided', () => {
    const plan = planCardUpdate(existing, matchQuestions(m('Charlie')), true);
    expect(plan.find((a) => 'id' in a && a.id === 'id0')?.type).toBe('void');
  });

  it('becomes a title match before lock → new question inserted; after lock → nothing added', () => {
    expect(planCardUpdate(existing, matchQuestions(m('Bravo', { isTitleMatch: true })), false).some((a) => a.type === 'insert')).toBe(true);
    expect(planCardUpdate(existing, matchQuestions(m('Bravo', { isTitleMatch: true })), true).some((a) => a.type === 'insert')).toBe(false);
  });

  it('match cancelled: deleted before lock, voided after', () => {
    expect(planCardUpdate(existing, [], false).every((a) => a.type === 'delete')).toBe(true);
    expect(planCardUpdate(existing, [], true).every((a) => a.type === 'void')).toBe(true);
  });
});
