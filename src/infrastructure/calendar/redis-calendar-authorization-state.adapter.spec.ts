import { createHash } from 'crypto';

import { Redis } from 'ioredis';

import { RedisCalendarAuthorizationStateAdapter } from './redis-calendar-authorization-state.adapter';

// A tiny in-memory stand-in that keeps the real GETDEL semantics.
const fakeRedis = () => {
  const store = new Map<string, { value: string; ttl: number }>();
  return {
    store,
    set: jest.fn(
      async (key: string, value: string, _mode: 'EX', ttl: number) => {
        store.set(key, { value, ttl });
        return 'OK';
      },
    ),
    getdel: jest.fn(async (key: string) => {
      const entry = store.get(key);
      store.delete(key);
      return entry?.value ?? null;
    }),
  };
};

const payload = {
  tenantId: 'tenant-1',
  professionalId: 'pro-1',
  userId: 'user-1',
};

describe('RedisCalendarAuthorizationStateAdapter', () => {
  it('expires the state after ten minutes', async () => {
    const redis = fakeRedis();
    const adapter = new RedisCalendarAuthorizationStateAdapter(
      redis as unknown as Redis,
    );

    await adapter.issue(payload);

    expect([...redis.store.values()][0].ttl).toBe(600);
  });

  it('returns the stored tenant and the verifier behind the challenge', async () => {
    const adapter = new RedisCalendarAuthorizationStateAdapter(
      fakeRedis() as unknown as Redis,
    );

    const { state, codeChallenge } = await adapter.issue(payload);
    const consumed = await adapter.consume(state);

    expect(consumed).toMatchObject(payload);
    expect(
      createHash('sha256').update(consumed!.codeVerifier).digest('base64url'),
    ).toBe(codeChallenge);
  });

  it('works only once', async () => {
    const adapter = new RedisCalendarAuthorizationStateAdapter(
      fakeRedis() as unknown as Redis,
    );
    const { state } = await adapter.issue(payload);

    await adapter.consume(state);

    expect(await adapter.consume(state)).toBeNull();
  });

  it('knows nothing about a state it never issued', async () => {
    const adapter = new RedisCalendarAuthorizationStateAdapter(
      fakeRedis() as unknown as Redis,
    );

    expect(await adapter.consume('forged')).toBeNull();
  });

  it('issues a different state every time', async () => {
    const adapter = new RedisCalendarAuthorizationStateAdapter(
      fakeRedis() as unknown as Redis,
    );

    const first = await adapter.issue(payload);
    const second = await adapter.issue(payload);

    expect(first.state).not.toBe(second.state);
  });
});
