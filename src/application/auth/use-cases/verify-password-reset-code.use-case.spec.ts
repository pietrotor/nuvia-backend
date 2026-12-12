import { ConfigService } from '@nestjs/config';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { VerificationCode } from '@domain/auth/entities/verification-code.entity';
import {
  InvalidVerificationCodeError,
  VerificationCodeAttemptsExceededError,
} from '@domain/auth/exceptions/auth.exceptions';
import { VerificationCodeHasherPort } from '@domain/auth/ports/verification-code-hasher.port';
import { VerificationCodeRepository } from '@domain/auth/repositories/verification-code.repository';
import { VerificationChannel } from '@domain/auth/value-objects/verification-channel.vo';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import { ClockPort } from '@domain/common/ports/clock.port';
import { User } from '@domain/users/entities/user.entity';
import { UserRepository } from '@domain/users/repositories/user.repository';
import { Role } from '@domain/users/value-objects/role.vo';

import { VerifyPasswordResetCodeUseCase } from './verify-password-reset-code.use-case';

const now = new Date('2026-03-30T12:00:00.000Z');

const user = () =>
  new User({
    id: 'user-1',
    tenantId: 'tenant-1',
    name: 'Ana',
    email: 'ana@ritmo.test',
    password: 'hash',
    role: Role.OWNER,
    isActive: true,
  });

const activeCode = (
  overrides: Partial<ConstructorParameters<typeof VerificationCode>[0]> = {},
) =>
  new VerificationCode({
    id: 'vc-1',
    userId: 'user-1',
    tenantId: 'tenant-1',
    purpose: VerificationPurpose.PASSWORD_RESET,
    channel: VerificationChannel.EMAIL,
    destination: 'ana@ritmo.test',
    codeHash: 'code-hash',
    attempts: 0,
    maxAttempts: 5,
    expiresAt: new Date(now.getTime() + 10 * 60_000),
    ...overrides,
  });

describe('VerifyPasswordResetCodeUseCase', () => {
  let userRepository: jest.Mocked<Pick<UserRepository, 'findByEmailUnscoped'>>;
  let verificationCodes: jest.Mocked<
    Pick<
      VerificationCodeRepository,
      | 'findActiveByUserAndPurpose'
      | 'incrementAttempts'
      | 'markVerified'
      | 'invalidate'
    >
  >;
  let hasher: jest.Mocked<
    Pick<
      VerificationCodeHasherPort,
      'matches' | 'generateResetToken' | 'hashToken'
    >
  >;
  let audit: jest.Mocked<Pick<AuditRecorder, 'record'>>;
  let useCase: VerifyPasswordResetCodeUseCase;

  beforeEach(() => {
    userRepository = {
      findByEmailUnscoped: jest.fn().mockResolvedValue(user()),
    };
    verificationCodes = {
      findActiveByUserAndPurpose: jest.fn().mockResolvedValue(activeCode()),
      incrementAttempts: jest
        .fn()
        .mockImplementation(async () => activeCode({ attempts: 1 })),
      markVerified: jest.fn().mockResolvedValue(activeCode()),
      invalidate: jest.fn().mockResolvedValue(undefined),
    };
    hasher = {
      matches: jest.fn().mockReturnValue(true),
      generateResetToken: jest.fn().mockReturnValue('reset-token'),
      hashToken: jest.fn().mockReturnValue('token-hash'),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };

    useCase = new VerifyPasswordResetCodeUseCase(
      userRepository as unknown as UserRepository,
      verificationCodes as unknown as VerificationCodeRepository,
      hasher as unknown as VerificationCodeHasherPort,
      { now: () => now } as ClockPort,
      audit as unknown as AuditRecorder,
      {
        get: (_key: string, fallback: number) => fallback,
      } as unknown as ConfigService,
    );
  });

  it('issues a reset token when the code matches', async () => {
    const result = await useCase.execute({
      email: 'ana@ritmo.test',
      code: '123456',
    });

    expect(result.resetToken).toBe('reset-token');
    expect(verificationCodes.markVerified).toHaveBeenCalledWith(
      'vc-1',
      expect.objectContaining({ resetTokenHash: 'token-hash' }),
    );
  });

  it('rejects an expired or missing code', async () => {
    verificationCodes.findActiveByUserAndPurpose.mockResolvedValue(null);

    await expect(
      useCase.execute({ email: 'ana@ritmo.test', code: '123456' }),
    ).rejects.toThrow(InvalidVerificationCodeError);
  });

  it('rejects a wrong code and audits the failed attempt', async () => {
    hasher.matches.mockReturnValue(false);

    await expect(
      useCase.execute({ email: 'ana@ritmo.test', code: '000000' }),
    ).rejects.toThrow(InvalidVerificationCodeError);

    expect(audit.record).toHaveBeenCalled();
  });

  it('invalidates the code after the fifth failed attempt', async () => {
    hasher.matches.mockReturnValue(false);
    verificationCodes.incrementAttempts.mockResolvedValue(
      activeCode({ attempts: 5 }),
    );

    await expect(
      useCase.execute({ email: 'ana@ritmo.test', code: '000000' }),
    ).rejects.toThrow(VerificationCodeAttemptsExceededError);

    expect(verificationCodes.invalidate).toHaveBeenCalledWith('vc-1', now);
  });
});
