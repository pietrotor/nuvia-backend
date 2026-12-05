import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';

import { REDIS_COMMANDS } from '@infrastructure/redis/redis.constants';

const RELEASE_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
`;

// Covers a slow LLM turn plus the typing delay Evolution holds the HTTP call for.
const DEFAULT_HOLD_MS = 120_000;

@Injectable()
export class ConversationTurnGate {
  constructor(@Inject(REDIS_COMMANDS) private readonly redis: Redis) {}

  async tryAcquire(
    tenantId: string,
    conversationId: string,
    holdMs = DEFAULT_HOLD_MS,
  ): Promise<string | null> {
    const token = randomUUID();
    try {
      const result = await this.redis.set(
        this.key(tenantId, conversationId),
        token,
        'PX',
        holdMs,
        'NX',
      );
      return result === 'OK' ? token : null;
    } catch {
      // Fail-open: a Redis blip must not stall every conversation forever.
      return token;
    }
  }

  async release(
    tenantId: string,
    conversationId: string,
    token: string,
  ): Promise<void> {
    try {
      await this.redis.eval(
        RELEASE_LUA,
        1,
        this.key(tenantId, conversationId),
        token,
      );
    } catch {
      // Lease TTL will clear it.
    }
  }

  private key(tenantId: string, conversationId: string): string {
    return `agent:turn:${tenantId}:${conversationId}`;
  }
}
