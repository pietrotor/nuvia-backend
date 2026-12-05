import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import {
  InvalidVerificationCodeError,
  VerificationCodeAttemptsExceededError,
} from '@domain/auth/exceptions/auth.exceptions';
import {
  VERIFICATION_CODE_HASHER_PORT,
  VerificationCodeHasherPort,
} from '@domain/auth/ports/verification-code-hasher.port';
import {
  VERIFICATION_CODE_REPOSITORY,
  VerificationCodeRepository,
} from '@domain/auth/repositories/verification-code.repository';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import {
  USER_REPOSITORY,
  UserRepository,
} from '@domain/users/repositories/user.repository';

import {
  PASSWORD_RESET_DEFAULT_TOKEN_TTL_MINUTES,
  PASSWORD_RESET_MAX_ATTEMPTS,
} from '../password-reset.constants';
import { VerifyPasswordResetCodeDto } from '../dto/verify-password-reset-code.dto';

export interface VerifyPasswordResetCodeResult {
  resetToken: string;
  expiresAt: Date;
}

@Injectable()
export class VerifyPasswordResetCodeUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
    @Inject(VERIFICATION_CODE_REPOSITORY)
    private readonly verificationCodes: VerificationCodeRepository,
    @Inject(VERIFICATION_CODE_HASHER_PORT)
    private readonly hasher: VerificationCodeHasherPort,
    @Inject(CLOCK_PORT)
    private readonly clock: ClockPort,
    private readonly audit: AuditRecorder,
    private readonly config: ConfigService,
  ) {}

  async execute(
    dto: VerifyPasswordResetCodeDto,
    ip?: string,
  ): Promise<VerifyPasswordResetCodeResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userRepository.findByEmailUnscoped(email);
    if (!user || !user.isActive) throw new InvalidVerificationCodeError();

    const now = this.clock.now();
    const record = await this.verificationCodes.findActiveByUserAndPurpose(
      user.id,
      VerificationPurpose.PASSWORD_RESET,
    );

    if (!record || !record.isUsable(now)) {
      throw new InvalidVerificationCodeError();
    }

    const updated = await this.verificationCodes.incrementAttempts(record.id);
    if (!updated) throw new InvalidVerificationCodeError();

    if (!this.hasher.matches(dto.code, updated.codeHash)) {
      await this.audit.record({
        action: AuditAction.PASSWORD_RESET_FAILED_ATTEMPT,
        entity: 'verification_code',
        entityId: updated.id,
        tenantId: user.tenantId,
        userId: user.id,
        ip,
      });

      if (updated.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
        await this.verificationCodes.invalidate(updated.id, now);
        throw new VerificationCodeAttemptsExceededError();
      }

      throw new InvalidVerificationCodeError();
    }

    const ttlMinutes = Number(
      this.config.get(
        'PASSWORD_RESET_TOKEN_TTL_MINUTES',
        PASSWORD_RESET_DEFAULT_TOKEN_TTL_MINUTES,
      ),
    );
    const resetToken = this.hasher.generateResetToken();
    const resetTokenHash = this.hasher.hashToken(resetToken);
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);

    await this.verificationCodes.markVerified(updated.id, {
      verifiedAt: now,
      resetTokenHash,
      resetTokenExpiresAt: expiresAt,
    });

    return { resetToken, expiresAt };
  }
}
