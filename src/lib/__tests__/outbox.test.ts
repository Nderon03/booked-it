import { addItem, drain, isOffline, type OutboxItem } from '@/lib/outboxCore';

const item = (key: string, user = 'me', at = 0): OutboxItem => ({ key, user, fn: 'submit', args: { key }, label: key, at });

describe('outbox', () => {
  it('a newer change to the same pick replaces the waiting one, at the back', () => {
    const list = addItem(addItem(addItem([], item('a')), item('b')), { ...item('a'), args: { v: 2 } });
    expect(list.map((i) => i.key)).toEqual(['b', 'a']);
    expect(list[1].args).toEqual({ v: 2 });
  });

  it('tells a dropped connection from the server saying no', () => {
    expect(isOffline(new TypeError('Failed to fetch'))).toBe(true);
    expect(isOffline({ message: 'TypeError: Network request failed' })).toBe(true);
    expect(isOffline(new Error('Too late. That one has kicked off.'))).toBe(false);
  });

  it('sends in order, drops refusals with the reason, and stops when still offline', async () => {
    const send = jest.fn(async (_fn: string, args: Record<string, unknown>) => {
      if (args.key === 'late') throw new Error('Too late. That one has kicked off.');
      if (args.key === 'net') throw new TypeError('Failed to fetch');
      return null;
    });
    const r = await drain([item('a'), item('late'), item('net'), item('b'), item('theirs', 'someone-else')], 'me', send);
    expect(r.sent.map((i) => i.key)).toEqual(['a']);
    expect(r.failed).toEqual([{ key: 'late', label: 'late', message: 'Too late. That one has kicked off.' }]);
    expect(r.left.map((i) => i.key)).toEqual(['net', 'b', 'theirs']);
    expect(send).toHaveBeenCalledTimes(3); // b waits behind the dropped connection; someone else's is never sent
  });
});
