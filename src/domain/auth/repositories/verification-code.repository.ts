import { VerificationCode } from '../entities/verification-code.entity';
import { VerificationChannel } from '../value-objects/verification-channel.vo';
import { VerificationPurpose } from '../value-objects/verification-purpose.vo';

export interface CreateVerificationCodeData {
  userId: string;
  tenantId: string | null;
  purpose: VerificationPurpose;
  channel: VerificationChannel;
  destination: string;
  codeHash: string;
  maxAttempts: number;
  expiresAt: Date;
  requestIp?: string | null;
}

// All methods are unscoped: password recovery runs before there is a tenant in
// context, and superadmins have no tenant at all. Do not use them elsewhere.
export interface VerificationCodeRepository {
  create(data: CreateVerificationCodeData): Promise<VerificationCode>;

  findActiveByUserAndPurpose(
    userId: string,
    purpose: VerificationPurpose,
  ): Promise<VerificationCode | null>;

  findLatestByUserAndPurpose(
    userId: string,
    purpose: VerificationPurpose,
  ): Promise<VerificationCode | null>;

  findByResetTokenHash(
    resetTokenHash: string,
  ): Promise<VerificationCode | null>;

  incrementAttempts(id: string): Promise<VerificationCode | null>;

  markVerified(
    id: string,
    data: {
      verifiedAt: Date;
      resetTokenHash: string;
      resetTokenExpiresAt: Date;
    },
  ): Promise<VerificationCode | null>;

  consume(id: string, consumedAt: Date): Promise<VerificationCode | null>;

  invalidateActiveForUser(
    userId: string,
    purpose: VerificationPurpose,
    invalidatedAt: Date,
  ): Promise<void>;

  invalidate(id: string, invalidatedAt: Date): Promise<void>;

  countCreatedSince(
    userId: string,
    purpose: VerificationPurpose,
    since: Date,
  ): Promise<number>;
}

export const VERIFICATION_CODE_REPOSITORY = 'VerificationCodeRepository';
