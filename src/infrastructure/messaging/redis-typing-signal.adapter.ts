import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';

import { TypingSignalPort } from '@domain/messaging/ports/typing-signal.port';
import { REDIS_COMMANDS } from '@infrastructure/redis/redis.constants';

const DEFAULT_TTL_MS = 8_000;

@Injectable()
export class RedisTypingSignalAdapter implements TypingSignalPort {
  constructor(@Inject(REDIS_COMMANDS) private readonly redis: Redis) {}

  async markComposing(input: {
    tenantId: string;
    clientPhoneE164: string;
    ttlMs?: number;
  }): Promise<void> {
    try {
      await this.redis.set(
        this.key(input.tenantId, input.clientPhoneE164),
        '1',
        'PX',
        input.ttlMs ?? DEFAULT_TTL_MS,
      );
    } catch {
      // Presence is pacing, never delivery.
    }
  }

  async markPaused(input: {
    tenantId: string;
    clientPhoneE164: string;
  }): Promise<void> {
    try {
      await this.redis.del(this.key(input.tenantId, input.clientPhoneE164));
    } catch {
      // Presence is pacing, never delivery.
    }
  }

  async isComposing(input: {
    tenantId: string;
    clientPhoneE164: string;
  }): Promise<boolean> {
    try {
      return (
        (await this.redis.get(
          this.key(input.tenantId, input.clientPhoneE164),
        )) === '1'
      );
    } catch {
      return false;
    }
  }

  private key(tenantId: string, clientPhoneE164: string): string {
    return `agent:typing:${tenantId}:${clientPhoneE164}`;
  }
}
