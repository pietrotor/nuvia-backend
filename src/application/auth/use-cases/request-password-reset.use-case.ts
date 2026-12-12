import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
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
import { VerificationChannel } from '@domain/auth/value-objects/verification-channel.vo';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import {
  TENANT_REPOSITORY,
  TenantRepository,
} from '@domain/tenants/repositories/tenant.repository';
import {
  USER_REPOSITORY,
  UserRepository,
} from '@domain/users/repositories/user.repository';

import {
  PASSWORD_RESET_DEFAULT_CODE_TTL_MINUTES,
  PASSWORD_RESET_MAX_ATTEMPTS,
  PASSWORD_RESET_MAX_REQUESTS_PER_HOUR,
  PASSWORD_RESET_REQUEST_COOLDOWN_MS,
} from '../password-reset.constants';
import { RequestPasswordResetDto } from '../dto/request-password-reset.dto';

@Injectable()
export class RequestPasswordResetUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
    @Inject(TENANT_REPOSITORY)
    private readonly tenantRepository: TenantRepository,
    @Inject(VERIFICATION_CODE_REPOSITORY)
    private readonly verificationCodes: VerificationCodeRepository,
    @Inject(VERIFICATION_CODE_HASHER_PORT)
    private readonly hasher: VerificationCodeHasherPort,
    @Inject(AUTH_DELIVERY_SCHEDULER_PORT)
    private readonly scheduler: AuthDeliverySchedulerPort,
    @Inject(CLOCK_PORT)
    private readonly clock: ClockPort,
    private readonly audit: AuditRecorder,
    private readonly config: ConfigService,
  ) {}

  async execute(dto: RequestPasswordResetDto, ip?: string): Promise<void> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userRepository.findByEmailUnscoped(email);

    // Always succeed from the caller's point of view — no user enumeration.
    if (!user || !user.isActive) return;

    if (user.tenantId) {
      const tenant = await this.tenantRepository.findById(user.tenantId);
      if (!tenant?.canOperate()) return;
    }

    const now = this.clock.now();
    const purpose = VerificationPurpose.PASSWORD_RESET;

    const latest = await this.verificationCodes.findLatestByUserAndPurpose(
      user.id,
      purpose,
    );
    if (
      latest?.createdAt &&
      now.getTime() - latest.createdAt.getTime() <
        PASSWORD_RESET_REQUEST_COOLDOWN_MS
    ) {
      return;
    }

    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const recentCount = await this.verificationCodes.countCreatedSince(
      user.id,
      purpose,
      hourAgo,
    );
    if (recentCount >= PASSWORD_RESET_MAX_REQUESTS_PER_HOUR) return;

    const ttlMinutes = Number(
      this.config.get(
        'PASSWORD_RESET_CODE_TTL_MINUTES',
        PASSWORD_RESET_DEFAULT_CODE_TTL_MINUTES,
      ),
    );
    const code = this.hasher.generateCode();
    const codeHash = this.hasher.hash(code);
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);

    await this.verificationCodes.invalidateActiveForUser(user.id, purpose, now);

    await this.verificationCodes.create({
      userId: user.id,
      tenantId: user.tenantId,
      purpose,
      channel: VerificationChannel.EMAIL,
      destination: user.email,
      codeHash,
      maxAttempts: PASSWORD_RESET_MAX_ATTEMPTS,
      expiresAt,
      requestIp: ip ?? null,
    });

    await this.scheduler.scheduleVerificationCodeDelivery({
      channel: VerificationChannel.EMAIL,
      purpose,
      destination: user.email,
      recipientName: user.name,
      code,
      expiresInMinutes: ttlMinutes,
    });

    await this.audit.record({
      action: AuditAction.PASSWORD_RESET_REQUESTED,
      entity: 'user',
      entityId: user.id,
      tenantId: user.tenantId,
      userId: user.id,
      ip,
    });
  }
}
