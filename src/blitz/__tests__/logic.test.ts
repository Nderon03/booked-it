import { clockSkew, outcome, outcomeLine, secondsLeft } from '../logic';
import type { BlitzPlayer } from '../api';

const p = (over: Partial<BlitzPlayer>): BlitzPlayer => ({ user_id: 'x', name: 'Sam', me: false, state: 'done', score: 0, guesses: [], ...over });

describe('Blitz clock', () => {
  it('counts down from the server start, corrected for a phone that runs fast or slow', () => {
    const started = '2026-12-07T12:00:00.000Z';
    const t = Date.parse(started);
    expect(secondsLeft({ started_at: null, seconds: 60 }, t)).toBe(60);
    expect(secondsLeft({ started_at: started, seconds: 60 }, t + 10_500)).toBe(50);
    expect(secondsLeft({ started_at: started, seconds: 60 }, t + 90_000)).toBe(0);
    // the phone is 5 seconds behind the server
    const skew = clockSkew('2026-12-07T12:00:05.000Z', t);
    expect(skew).toBe(5000);
    expect(secondsLeft({ started_at: started, seconds: 60 }, t, skew)).toBe(55);
  });
});

describe('Blitz result', () => {
  it('waits until both have played, then says who won', () => {
    expect(outcome([p({ me: true, score: 4 })])).toMatchObject({ state: 'waiting', them: null });
    expect(outcomeLine(outcome([p({ me: true, score: 4 })]))).toBe('Waiting for a friend to take you on.');
    expect(outcomeLine(outcome([p({ me: true, score: 4 }), p({ state: 'playing', score: null })]))).toBe('Sam is playing now…');
    expect(outcomeLine(outcome([p({ me: true, score: 4 }), p({ state: 'waiting', score: null })]))).toBe('Waiting for Sam to play.');
    expect(outcomeLine(outcome([p({ me: true, score: 9 }), p({ score: 7 })]))).toBe('You beat Sam 9–7.');
    expect(outcomeLine(outcome([p({ me: true, score: 3 }), p({ score: 7 })]))).toBe('Sam beat you 7–3.');
    expect(outcomeLine(outcome([p({ me: true, score: 5 }), p({ score: 5 })]))).toBe('A draw, 5–5.');
  });
});
