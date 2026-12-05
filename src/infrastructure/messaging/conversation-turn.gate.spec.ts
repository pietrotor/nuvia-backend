import { ConversationTurnGate } from './conversation-turn.gate';

class MemoryRedis {
  private readonly store = new Map<
    string,
    { value: string; expiresAt: number }
  >();

  async set(
    key: string,
    value: string,
    px: 'PX',
    holdMs: number,
    nx: 'NX',
  ): Promise<'OK' | null> {
    void px;
    void nx;
    const existing = this.store.get(key);
    if (existing && existing.expiresAt > Date.now()) return null;
    this.store.set(key, { value, expiresAt: Date.now() + holdMs });
    return 'OK';
  }

  async eval(
    _script: string,
    _numKeys: number,
    key: string,
    token: string,
  ): Promise<number> {
    const existing = this.store.get(key);
    if (!existing || existing.value !== token) return 0;
    this.store.delete(key);
    return 1;
  }
}

describe('ConversationTurnGate', () => {
  it('lets only one turn hold the conversation at a time', async () => {
    const gate = new ConversationTurnGate(new MemoryRedis() as never);

    const first = await gate.tryAcquire('t1', 'cv1');
    const second = await gate.tryAcquire('t1', 'cv1');

    expect(first).toBeTruthy();
    expect(second).toBeNull();

    await gate.release('t1', 'cv1', first!);
    const third = await gate.tryAcquire('t1', 'cv1');
    expect(third).toBeTruthy();
  });

  it('isolates conversations from each other', async () => {
    const gate = new ConversationTurnGate(new MemoryRedis() as never);

    const first = await gate.tryAcquire('t1', 'cv1');
    const other = await gate.tryAcquire('t1', 'cv2');

    expect(first).toBeTruthy();
    expect(other).toBeTruthy();
  });
});
