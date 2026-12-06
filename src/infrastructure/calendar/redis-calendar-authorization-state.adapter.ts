import { createHash, randomBytes } from 'crypto';

import { Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';

import {
  CalendarAuthorizationStatePayload,
  CalendarAuthorizationStatePort,
  ConsumedCalendarAuthorizationState,
  IssuedCalendarAuthorizationState,
} from '@domain/calendar-sync/ports/calendar-authorization-state.port';
import { REDIS_COMMANDS } from '@infrastructure/redis/redis.constants';

const STATE_TTL_SECONDS = 10 * 60;
const KEY_PREFIX = 'calendar:oauth-state:';

const base64Url = (bytes: Buffer): string => bytes.toString('base64url');

@Injectable()
export class RedisCalendarAuthorizationStateAdapter
  implements CalendarAuthorizationStatePort
{
  constructor(@Inject(REDIS_COMMANDS) private readonly redis: Redis) {}

  async issue(
    payload: CalendarAuthorizationStatePayload,
  ): Promise<IssuedCalendarAuthorizationState> {
    const state = base64Url(randomBytes(32));
    const codeVerifier = base64Url(randomBytes(48));
    const codeChallenge = base64Url(
      createHash('sha256').update(codeVerifier).digest(),
    );

    const record: ConsumedCalendarAuthorizationState = {
      ...payload,
      codeVerifier,
    };
    await this.redis.set(
      KEY_PREFIX + state,
      JSON.stringify(record),
      'EX',
      STATE_TTL_SECONDS,
    );
    return { state, codeChallenge };
  }

  async consume(
    state: string,
  ): Promise<ConsumedCalendarAuthorizationState | null> {
    // GETDEL: reading and deleting are one step, so a replayed callback finds nothing.
    const raw = await this.redis.getdel(KEY_PREFIX + state);
    if (!raw) return null;
    return JSON.parse(raw) as ConsumedCalendarAuthorizationState;
  }
}
