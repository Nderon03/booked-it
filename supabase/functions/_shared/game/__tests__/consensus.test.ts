import { resolveQuestion, type ResultReport } from '../consensus.ts';

const q = { id: 'q1', optionIds: ['a', 'b', 'c'], adminConfirmOnly: false };
const r = (source: string, answer: ResultReport['answer'], extra: Partial<ResultReport> = {}): ResultReport => ({
  questionId: 'q1',
  source,
  answer,
  createdAt: '2027-02-01T05:00:00Z',
  ...extra,
});

describe('results consensus', () => {
  it('waits with no reports or a single source', () => {
    expect(resolveQuestion(q, []).state).toBe('waiting');
    expect(resolveQuestion(q, [r('s1', ['a'])]).state).toBe('waiting');
  });

  it('settles when two independent sources agree', () => {
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['a'])])).toEqual({ state: 'settled', correctOptionIds: ['a'], by: 'sources' });
  });

  it('the same source twice is not two sources', () => {
    expect(resolveQuestion(q, [r('s1', ['a']), r('s1', ['a'], { createdAt: '2027-02-01T06:00:00Z' })]).state).toBe('waiting');
  });

  it('disagreement goes to a person', () => {
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['b'])]).state).toBe('manual');
  });

  it('an unsure source goes to a person even if two others agree', () => {
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['a']), r('s3', null)]).state).toBe('manual');
  });

  it('an answer that is not one of the options is never accepted', () => {
    expect(resolveQuestion(q, [r('s1', ['zzz']), r('s2', ['zzz'])]).state).toBe('manual');
  });

  it('multiple answers only for multi-correct questions', () => {
    expect(resolveQuestion(q, [r('s1', ['a', 'b']), r('s2', ['b', 'a'])]).state).toBe('manual');
    expect(resolveQuestion({ ...q, multiCorrect: true }, [r('s1', ['a', 'b']), r('s2', ['b', 'a'])])).toEqual({ state: 'settled', correctOptionIds: ['a', 'b'], by: 'sources' });
  });

  it('two sources saying the match did not happen → void', () => {
    expect(resolveQuestion(q, [r('s1', 'void'), r('s2', 'void')])).toEqual({ state: 'void', by: 'sources' });
  });

  it('a source updating its answer: the latest report per source counts', () => {
    const reports = [r('s1', ['b']), r('s1', ['a'], { createdAt: '2027-02-01T07:00:00Z' }), r('s2', ['a'])];
    expect(resolveQuestion(q, reports).state).toBe('settled');
  });

  it('admin-confirm-only questions never auto-settle, but show a suggestion', () => {
    const res = resolveQuestion({ ...q, adminConfirmOnly: true }, [r('s1', ['a']), r('s2', ['a'])]);
    expect(res).toMatchObject({ state: 'manual', suggestion: ['a'] });
  });

  it('the latest admin decision overrides sources (corrections)', () => {
    const reports = [r('s1', ['a']), r('s2', ['a']), r('admin', ['b'], { isAdmin: true }), r('admin', ['c'], { isAdmin: true, createdAt: '2027-02-02T00:00:00Z' })];
    expect(resolveQuestion(q, reports)).toEqual({ state: 'settled', correctOptionIds: ['c'], by: 'admin' });
    expect(resolveQuestion(q, [r('admin', 'void', { isAdmin: true })])).toEqual({ state: 'void', by: 'admin' });
  });
});
