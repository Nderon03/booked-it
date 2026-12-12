import { contradictions, correctedAnswer, majority, resolveQuestion, type ResultReport } from '../consensus.ts';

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

  it('an unsure source does not block sources that are clear', () => {
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['a']), r('s3', null)])).toEqual({ state: 'settled', correctOptionIds: ['a'], by: 'sources' });
  });

  it('if no source can tell, it goes to a person', () => {
    expect(resolveQuestion(q, [r('s1', null), r('s2', null)])).toMatchObject({ state: 'manual', reason: 'No source could tell the result' });
  });

  const end = new Date('2027-02-01T05:00:00Z');
  const at = (h: number) => ({ now: new Date(end.getTime() + h * 3600_000), oneSourceFrom: new Date(end.getTime() + 2 * 3600_000) });

  it('one clear source settles once the grace window passes with nobody disagreeing', () => {
    expect(resolveQuestion(q, [r('s1', ['a'])], at(1)).state).toBe('waiting');
    expect(resolveQuestion(q, [r('s1', ['a'])], at(2))).toEqual({ state: 'settled', correctOptionIds: ['a'], by: 'sources' });
  });

  it('one clear source plus one unsure (an unclear finish) settles after the grace window', () => {
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', null)], at(3))).toEqual({ state: 'settled', correctOptionIds: ['a'], by: 'sources' });
  });

  it('a 1-1 split is flagged even after the grace window', () => {
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['b'])], at(5))).toMatchObject({ state: 'manual', reason: 'Sources disagree' });
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['b']), r('s3', ['a']), r('s4', ['b'])], at(5))).toMatchObject({ state: 'manual' });
  });

  it('a clear majority settles a disagreement (Raw 7 Dec: two sites said submission, one said pinfall)', () => {
    expect(resolveQuestion(q, [r('wrestleview', ['b']), r('wrestlinginc', ['a']), r('pwmania', ['b'])])).toEqual({ state: 'settled', correctOptionIds: ['b'], by: 'sources' });
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['a']), r('s3', ['a']), r('s4', ['b']), r('s5', ['b'])])).toMatchObject({ state: 'manual' }); // 3 v 2 is not clear
    expect(resolveQuestion(q, [r('s1', 'void'), r('s2', 'void'), r('s3', ['a'])])).toEqual({ state: 'void', by: 'sources' });
    expect(majority([r('s1', ['a']), r('s2', ['b'])])).toBeNull();
  });

  it('after publishing: scores are corrected only when the majority has moved', () => {
    const pub = { ...q, status: 'settled', correctOptionIds: ['a'] };
    expect(correctedAnswer(pub, [r('s1', ['a']), r('s2', ['a']), r('s3', ['b'])])).toBeNull(); // one site disagreeing: nothing changes
    expect(correctedAnswer(pub, [r('s1', ['b']), r('s2', ['b']), r('s3', ['a'])])).toEqual({ state: 'settled', correctOptionIds: ['b'], by: 'sources' });
    expect(correctedAnswer({ ...q, status: 'void', correctOptionIds: [] }, [r('s1', ['b']), r('s2', ['b'])])).toMatchObject({ state: 'settled' });
    expect(correctedAnswer(pub, [r('s1', ['b']), r('s2', ['b']), r('admin', ['a'], { isAdmin: true })])).toBeNull(); // an admin's word stands
  });

  it('WWE.com alone settles straight away, and is the suggestion when sites disagree', () => {
    expect(resolveQuestion(q, [r('source:wwe.com', ['b'])], at(0))).toEqual({ state: 'settled', correctOptionIds: ['b'], by: 'sources' });
    // WWE.com counts double: it outvotes one site, but not two
    expect(resolveQuestion(q, [r('s1', ['a']), r('source:wwe.com', ['b'])], at(0))).toEqual({ state: 'settled', correctOptionIds: ['b'], by: 'sources' });
    expect(resolveQuestion(q, [r('s1', ['a']), r('s2', ['a']), r('source:wwe.com', ['b'])], at(0))).toMatchObject({ state: 'manual', suggestion: ['b'] });
  });

  it('spots a source that contradicts a published answer', () => {
    const pub = { ...q, status: 'settled', correctOptionIds: ['a'] };
    expect(contradictions(pub, [r('s1', ['a']), r('s2', ['a'])])).toEqual([]);
    expect(contradictions(pub, [r('s1', ['a']), r('s2', ['a']), r('s2', ['b'], { createdAt: '2027-02-02T05:00:00Z' })]).map((x) => x.source)).toEqual(['s2']);
    expect(contradictions(pub, [r('s1', null)])).toEqual([]);
    expect(contradictions({ ...q, status: 'open', correctOptionIds: [] }, [r('s1', ['b'])])).toEqual([]);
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

describe('WWE.com as the results pages save it', () => {
  it('"source:www.wwe.com" is the official source too', () => {
    const res = resolveQuestion({ id: 'q', optionIds: ['a', 'b'], adminConfirmOnly: false }, [{ questionId: 'q', source: 'source:www.wwe.com', answer: ['a'], createdAt: '2027-01-01T00:00:00Z' }]);
    expect(res).toEqual({ state: 'settled', correctOptionIds: ['a'], by: 'sources' });
  });
});
