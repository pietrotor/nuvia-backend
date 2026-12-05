import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { VerificationCode } from '@domain/auth/entities/verification-code.entity';
import { InvalidPasswordResetTokenError } from '@domain/auth/exceptions/auth.exceptions';
import { AuthDeliverySchedulerPort } from '@domain/auth/ports/auth-delivery-scheduler.port';
import { VerificationCodeHasherPort } from '@domain/auth/ports/verification-code-hasher.port';
import { VerificationCodeRepository } from '@domain/auth/repositories/verification-code.repository';
import { VerificationChannel } from '@domain/auth/value-objects/verification-channel.vo';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import { ClockPort } from '@domain/common/ports/clock.port';
import { PasswordHasherPort } from '@domain/users/ports/password-hasher.port';
import { User } from '@domain/users/entities/user.entity';
import { UserRepository } from '@domain/users/repositories/user.repository';
import { Role } from '@domain/users/value-objects/role.vo';

import { ConfirmPasswordResetUseCase } from './confirm-password-reset.use-case';

const now = new Date('2026-03-30T12:00:00.000Z');

const verifiedCode = () =>
  new VerificationCode({
    id: 'vc-1',
    userId: 'user-1',
    tenantId: 'tenant-1',
    purpose: VerificationPurpose.PASSWORD_RESET,
    channel: VerificationChannel.EMAIL,
    destination: 'ana@ritmo.test',
    codeHash: 'code-hash',
    attempts: 1,
    maxAttempts: 5,
    expiresAt: new Date(now.getTime() + 10 * 60_000),
    verifiedAt: now,
    resetTokenHash: 'token-hash',
    resetTokenExpiresAt: new Date(now.getTime() + 10 * 60_000),
  });

const user = (passwordChangedAt: Date | null = null) =>
  new User({
    id: 'user-1',
    tenantId: 'tenant-1',
    name: 'Ana',
    email: 'ana@ritmo.test',
    password: 'new-hash',
    role: Role.OWNER,
    isActive: true,
    passwordChangedAt,
  });

describe('ConfirmPasswordResetUseCase', () => {
  let userRepository: jest.Mocked<
    Pick<UserRepository, 'updatePasswordUnscoped'>
  >;
  let verificationCodes: jest.Mocked<
    Pick<VerificationCodeRepository, 'findByResetTokenHash' | 'consume'>
  >;
  let codeHasher: jest.Mocked<Pick<VerificationCodeHasherPort, 'hashToken'>>;
  let passwordHasher: jest.Mocked<Pick<PasswordHasherPort, 'hash'>>;
  let scheduler: jest.Mocked<
    Pick<AuthDeliverySchedulerPort, 'schedulePasswordChangedNotice'>
  >;
  let audit: jest.Mocked<Pick<AuditRecorder, 'record'>>;
  let useCase: ConfirmPasswordResetUseCase;

  beforeEach(() => {
    userRepository = {
      updatePasswordUnscoped: jest.fn().mockResolvedValue(user(now)),
    };
    verificationCodes = {
      findByResetTokenHash: jest.fn().mockResolvedValue(verifiedCode()),
      consume: jest.fn().mockResolvedValue(verifiedCode()),
    };
    codeHasher = { hashToken: jest.fn().mockReturnValue('token-hash') };
    passwordHasher = { hash: jest.fn().mockResolvedValue('new-hash') };
    scheduler = {
      schedulePasswordChangedNotice: jest.fn().mockResolvedValue(undefined),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };

    useCase = new ConfirmPasswordResetUseCase(
      userRepository as unknown as UserRepository,
      verificationCodes as unknown as VerificationCodeRepository,
      codeHasher as unknown as VerificationCodeHasherPort,
      passwordHasher as unknown as PasswordHasherPort,
      scheduler as unknown as AuthDeliverySchedulerPort,
      { now: () => now } as ClockPort,
      audit as unknown as AuditRecorder,
    );
  });

  it('updates the password, consumes the token and notifies', async () => {
    await useCase.execute({
      resetToken: 'plain-token',
      newPassword: 'OtraSecreta456',
    });

    expect(userRepository.updatePasswordUnscoped).toHaveBeenCalledWith(
      'user-1',
      'new-hash',
    );
    expect(verificationCodes.consume).toHaveBeenCalledWith('vc-1', now);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.PASSWORD_RESET_COMPLETED,
      }),
    );
    expect(scheduler.schedulePasswordChangedNotice).toHaveBeenCalled();
  });

  it('rejects a reused or expired reset token', async () => {
    const consumed = verifiedCode();
    verificationCodes.findByResetTokenHash.mockResolvedValue(
      new VerificationCode({
        id: consumed.id,
        userId: consumed.userId,
        tenantId: consumed.tenantId,
        purpose: consumed.purpose,
        channel: consumed.channel,
        destination: consumed.destination,
        codeHash: consumed.codeHash,
        attempts: consumed.attempts,
        maxAttempts: consumed.maxAttempts,
        expiresAt: consumed.expiresAt,
        verifiedAt: consumed.verifiedAt,
        resetTokenHash: consumed.resetTokenHash,
        resetTokenExpiresAt: consumed.resetTokenExpiresAt,
        consumedAt: now,
      }),
    );

    await expect(
      useCase.execute({
        resetToken: 'plain-token',
        newPassword: 'OtraSecreta456',
      }),
    ).rejects.toThrow(InvalidPasswordResetTokenError);

    expect(userRepository.updatePasswordUnscoped).not.toHaveBeenCalled();
  });
});
