import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { VerificationCodeHasherPort } from '@domain/auth/ports/verification-code-hasher.port';

@Injectable()
export class HmacVerificationCodeHasherAdapter
  implements VerificationCodeHasherPort
{
  constructor(private readonly config: ConfigService) {}

  generateCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  hash(code: string): string {
    return createHmac('sha256', this.pepper()).update(code).digest('hex');
  }

  matches(code: string, hash: string): boolean {
    const candidate = Buffer.from(this.hash(code), 'hex');
    const expected = Buffer.from(hash, 'hex');
    if (candidate.length !== expected.length) return false;
    return timingSafeEqual(candidate, expected);
  }

  generateResetToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashToken(token: string): string {
    return createHmac('sha256', this.pepper()).update(token).digest('hex');
  }

  private pepper(): string {
    return this.config.getOrThrow<string>('VERIFICATION_CODE_SECRET');
  }
}
