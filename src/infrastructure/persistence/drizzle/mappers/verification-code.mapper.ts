import { VerificationCode } from '@domain/auth/entities/verification-code.entity';
import { VerificationChannel } from '@domain/auth/value-objects/verification-channel.vo';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import { VerificationCodeSchema } from '../schema/verification-code.schema';

export class VerificationCodeMapper {
  static toDomain(row: VerificationCodeSchema): VerificationCode {
    return new VerificationCode({
      id: row.id,
      userId: row.userId,
      tenantId: row.tenantId,
      purpose: row.purpose as VerificationPurpose,
      channel: row.channel as VerificationChannel,
      destination: row.destination,
      codeHash: row.codeHash,
      attempts: row.attempts,
      maxAttempts: row.maxAttempts,
      expiresAt: row.expiresAt,
      verifiedAt: row.verifiedAt,
      resetTokenHash: row.resetTokenHash,
      resetTokenExpiresAt: row.resetTokenExpiresAt,
      consumedAt: row.consumedAt,
      invalidatedAt: row.invalidatedAt,
      requestIp: row.requestIp,
      createdAt: row.createdAt,
    });
  }
}
