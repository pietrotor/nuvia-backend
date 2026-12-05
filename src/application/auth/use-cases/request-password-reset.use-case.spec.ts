import { ConfigService } from '@nestjs/config';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { AuthDeliverySchedulerPort } from '@domain/auth/ports/auth-delivery-scheduler.port';
import { VerificationCodeHasherPort } from '@domain/auth/ports/verification-code-hasher.port';
import { VerificationCodeRepository } from '@domain/auth/repositories/verification-code.repository';
import { VerificationCode } from '@domain/auth/entities/verification-code.entity';
import { VerificationChannel } from '@domain/auth/value-objects/verification-channel.vo';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import { ClockPort } from '@domain/common/ports/clock.port';
import { Tenant } from '@domain/tenants/entities/tenant.entity';
import { TenantRepository } from '@domain/tenants/repositories/tenant.repository';
import { TenantStatus } from '@domain/tenants/value-objects/tenant-status.vo';
import { User } from '@domain/users/entities/user.entity';
import { UserRepository } from '@domain/users/repositories/user.repository';
import { Role } from '@domain/users/value-objects/role.vo';

import { RequestPasswordResetUseCase } from './request-password-reset.use-case';

const now = new Date('2026-03-30T12:00:00.000Z');

const activeUser = () =>
  new User({
    id: 'user-1',
    tenantId: 'tenant-1',
    name: 'Ana',
    email: 'ana@ritmo.test',
    password: 'hash',
    role: Role.OWNER,
    isActive: true,
  });

describe('RequestPasswordResetUseCase', () => {
  let userRepository: jest.Mocked<Pick<UserRepository, 'findByEmailUnscoped'>>;
  let tenantRepository: jest.Mocked<Pick<TenantRepository, 'findById'>>;
  let verificationCodes: jest.Mocked<
    Pick<
      VerificationCodeRepository,
      | 'findLatestByUserAndPurpose'
      | 'countCreatedSince'
      | 'invalidateActiveForUser'
      | 'create'
    >
  >;
  let hasher: jest.Mocked<
    Pick<VerificationCodeHasherPort, 'generateCode' | 'hash'>
  >;
  let scheduler: jest.Mocked<
    Pick<AuthDeliverySchedulerPort, 'scheduleVerificationCodeDelivery'>
  >;
  let audit: jest.Mocked<Pick<AuditRecorder, 'record'>>;
  let useCase: RequestPasswordResetUseCase;

  beforeEach(() => {
    userRepository = { findByEmailUnscoped: jest.fn() };
    tenantRepository = {
      findById: jest.fn().mockResolvedValue(
        new Tenant({
          id: 'tenant-1',
          name: 'Glow',
          status: TenantStatus.ACTIVE,
          timezone: 'America/La_Paz',
        }),
      ),
    };
    verificationCodes = {
      findLatestByUserAndPurpose: jest.fn().mockResolvedValue(null),
      countCreatedSince: jest.fn().mockResolvedValue(0),
      invalidateActiveForUser: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue({} as VerificationCode),
    };
    hasher = {
      generateCode: jest.fn().mockReturnValue('123456'),
      hash: jest.fn().mockReturnValue('code-hash'),
    };
    scheduler = {
      scheduleVerificationCodeDelivery: jest.fn().mockResolvedValue(undefined),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };

    useCase = new RequestPasswordResetUseCase(
      userRepository as unknown as UserRepository,
      tenantRepository as unknown as TenantRepository,
      verificationCodes as unknown as VerificationCodeRepository,
      hasher as unknown as VerificationCodeHasherPort,
      scheduler as unknown as AuthDeliverySchedulerPort,
      { now: () => now } as ClockPort,
      audit as unknown as AuditRecorder,
      {
        get: (_key: string, fallback: number) => fallback,
      } as unknown as ConfigService,
    );
  });

  it('creates a code and enqueues delivery for an active user', async () => {
    userRepository.findByEmailUnscoped.mockResolvedValue(activeUser());

    await useCase.execute({ email: ' Ana@Ritmo.test ' }, '1.2.3.4');

    expect(verificationCodes.invalidateActiveForUser).toHaveBeenCalled();
    expect(verificationCodes.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        codeHash: 'code-hash',
        channel: VerificationChannel.EMAIL,
        purpose: VerificationPurpose.PASSWORD_RESET,
      }),
    );
    expect(scheduler.scheduleVerificationCodeDelivery).toHaveBeenCalledWith(
      expect.objectContaining({
        code: '123456',
        destination: 'ana@ritmo.test',
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.PASSWORD_RESET_REQUESTED,
      }),
    );
  });

  it('does nothing for an unknown email (no enumeration)', async () => {
    userRepository.findByEmailUnscoped.mockResolvedValue(null);

    await useCase.execute({ email: 'nobody@test.com' });

    expect(verificationCodes.create).not.toHaveBeenCalled();
    expect(scheduler.scheduleVerificationCodeDelivery).not.toHaveBeenCalled();
  });

  it('does nothing for an inactive user', async () => {
    userRepository.findByEmailUnscoped.mockResolvedValue(
      new User({
        id: 'user-1',
        tenantId: 'tenant-1',
        name: 'Ana',
        email: 'ana@ritmo.test',
        password: 'hash',
        role: Role.OWNER,
        isActive: false,
      }),
    );

    await useCase.execute({ email: 'ana@ritmo.test' });

    expect(verificationCodes.create).not.toHaveBeenCalled();
  });

  it('silently ignores requests inside the cooldown window', async () => {
    userRepository.findByEmailUnscoped.mockResolvedValue(activeUser());
    verificationCodes.findLatestByUserAndPurpose.mockResolvedValue(
      new VerificationCode({
        id: 'vc-1',
        userId: 'user-1',
        tenantId: 'tenant-1',
        purpose: VerificationPurpose.PASSWORD_RESET,
        channel: VerificationChannel.EMAIL,
        destination: 'ana@ritmo.test',
        codeHash: 'x',
        attempts: 0,
        maxAttempts: 5,
        expiresAt: now,
        createdAt: new Date(now.getTime() - 10_000),
      }),
    );

    await useCase.execute({ email: 'ana@ritmo.test' });

    expect(verificationCodes.create).not.toHaveBeenCalled();
  });

  it('silently ignores when the hourly request limit is reached', async () => {
    userRepository.findByEmailUnscoped.mockResolvedValue(activeUser());
    verificationCodes.countCreatedSince.mockResolvedValue(5);

    await useCase.execute({ email: 'ana@ritmo.test' });

    expect(verificationCodes.create).not.toHaveBeenCalled();
  });
});
