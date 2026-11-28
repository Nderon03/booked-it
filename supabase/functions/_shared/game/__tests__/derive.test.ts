import { deriveAnswer, type KnownAnswer } from '../derive.ts';

const settled = (keys: string[], labels: string[] = []): KnownAnswer => ({ state: 'settled', correctKeys: keys, correctLabels: labels });
const waiting: KnownAnswer = { state: 'waiting', correctKeys: [], correctLabels: [] };
const voided: KnownAnswer = { state: 'void', correctKeys: [], correctLabels: [] };
const countQ = { key: 'show:title_changes_count', derived: 'title_changes_count' as const, options: ['0', '1', '2', '3-plus'].map((k) => ({ key: k, label: k })) };

describe('derived answers', () => {
  it('counts title changes from the card', () => {
    const a = new Map([['m1:title_change', settled(['yes'])], ['m2:title_change', settled(['no'])], ['m3:title_change', voided]]);
    expect(deriveAnswer(countQ, a)).toEqual({ state: 'settled', correctKeys: ['1'] });
  });

  it('waits while any title match is unresolved', () => {
    expect(deriveAnswer(countQ, new Map([['m1:title_change', settled(['yes'])], ['m2:title_change', waiting]])).state).toBe('waiting');
  });

  it('any DQ', () => {
    const q = { key: 'show:any_dq', derived: 'any_dq' as const, options: [{ key: 'yes', label: 'Yes' }, { key: 'no', label: 'No' }] };
    expect(deriveAnswer(q, new Map([['a:finish', settled(['pinfall'])], ['b:finish', settled(['dq'])]]))).toEqual({ state: 'settled', correctKeys: ['yes'] });
    expect(deriveAnswer(q, new Map([['a:finish', settled(['pinfall'])], ['b:finish', voided]]))).toEqual({ state: 'settled', correctKeys: ['no'] });
  });

  it('futures mirror the event answer by name, or fall to "Someone else"', () => {
    const f = { key: 'futures:mens', derived: 'mirror' as const, mirrorOf: 'mens:winner', options: [{ key: 'w1', label: 'W1' }, { key: 'someone-else', label: 'Someone else', isCatchAll: true }] };
    expect(deriveAnswer(f, new Map([['mens:winner', settled(['w1'], ['W1'])]]))).toEqual({ state: 'settled', correctKeys: ['w1'] });
    expect(deriveAnswer(f, new Map([['mens:winner', settled(['zz'], ['Total Surprise'])]]))).toEqual({ state: 'settled', correctKeys: ['someone-else'] });
    expect(deriveAnswer(f, new Map()).state).toBe('waiting');
    expect(deriveAnswer(f, new Map([['mens:winner', voided]])).state).toBe('void');
  });
});
