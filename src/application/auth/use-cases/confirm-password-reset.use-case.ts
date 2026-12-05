import { Inject, Injectable } from '@nestjs/common';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { InvalidPasswordResetTokenError } from '@domain/auth/exceptions/auth.exceptions';
import {
  AUTH_DELIVERY_SCHEDULER_PORT,
  AuthDeliverySchedulerPort,
} from '@domain/auth/ports/auth-delivery-scheduler.port';
import {
  VERIFICATION_CODE_HASHER_PORT,
  VerificationCodeHasherPort,
} from '@domain/auth/ports/verification-code-hasher.port';
import {
  VERIFICATION_CODE_REPOSITORY,
  VerificationCodeRepository,
} from '@domain/auth/repositories/verification-code.repository';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import {
  PASSWORD_HASHER_PORT,
  PasswordHasherPort,
} from '@domain/users/ports/password-hasher.port';
import {
  USER_REPOSITORY,
  UserRepository,
} from '@domain/users/repositories/user.repository';
import { UserNotFoundError } from '@domain/users/exceptions/user.exceptions';

import { ConfirmPasswordResetDto } from '../dto/confirm-password-reset.dto';

@Injectable()
export class ConfirmPasswordResetUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
    @Inject(VERIFICATION_CODE_REPOSITORY)
    private readonly verificationCodes: VerificationCodeRepository,
    @Inject(VERIFICATION_CODE_HASHER_PORT)
    private readonly codeHasher: VerificationCodeHasherPort,
    @Inject(PASSWORD_HASHER_PORT)
    private readonly passwordHasher: PasswordHasherPort,
    @Inject(AUTH_DELIVERY_SCHEDULER_PORT)
    private readonly scheduler: AuthDeliverySchedulerPort,
    @Inject(CLOCK_PORT)
    private readonly clock: ClockPort,
    private readonly audit: AuditRecorder,
  ) {}

  async execute(dto: ConfirmPasswordResetDto, ip?: string): Promise<void> {
    const now = this.clock.now();
    const tokenHash = this.codeHasher.hashToken(dto.resetToken);
    const record = await this.verificationCodes.findByResetTokenHash(tokenHash);

    if (!record || !record.isResetTokenValid(now)) {
      throw new InvalidPasswordResetTokenError();
    }

    const password = await this.passwordHasher.hash(dto.newPassword);
    const user = await this.userRepository.updatePasswordUnscoped(
      record.userId,
      password,
    );
    if (!user) throw new UserNotFoundError(record.userId);

    await this.verificationCodes.consume(record.id, now);

    await this.audit.record({
      action: AuditAction.PASSWORD_RESET_COMPLETED,
      entity: 'user',
      entityId: user.id,
      tenantId: user.tenantId,
      userId: user.id,
      ip,
    });

    await this.scheduler.schedulePasswordChangedNotice({
      destination: user.email,
      recipientName: user.name,
    });
  }
}
