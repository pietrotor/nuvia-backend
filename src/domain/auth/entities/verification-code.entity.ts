import { VerificationChannel } from '../value-objects/verification-channel.vo';
import { VerificationPurpose } from '../value-objects/verification-purpose.vo';

export interface VerificationCodeProps {
  id: string;
  userId: string;
  tenantId: string | null;
  purpose: VerificationPurpose;
  channel: VerificationChannel;
  destination: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  verifiedAt?: Date | null;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: Date | null;
  consumedAt?: Date | null;
  invalidatedAt?: Date | null;
  requestIp?: string | null;
  createdAt?: Date;
}

export class VerificationCode {
  public readonly id: string;
  public readonly userId: string;
  public readonly tenantId: string | null;
  public readonly purpose: VerificationPurpose;
  public readonly channel: VerificationChannel;
  public readonly destination: string;
  public readonly codeHash: string;
  public readonly attempts: number;
  public readonly maxAttempts: number;
  public readonly expiresAt: Date;
  public readonly verifiedAt: Date | null;
  public readonly resetTokenHash: string | null;
  public readonly resetTokenExpiresAt: Date | null;
  public readonly consumedAt: Date | null;
  public readonly invalidatedAt: Date | null;
  public readonly requestIp: string | null;
  public readonly createdAt?: Date;

  constructor(props: VerificationCodeProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.tenantId = props.tenantId;
    this.purpose = props.purpose;
    this.channel = props.channel;
    this.destination = props.destination;
    this.codeHash = props.codeHash;
    this.attempts = props.attempts;
    this.maxAttempts = props.maxAttempts;
    this.expiresAt = props.expiresAt;
    this.verifiedAt = props.verifiedAt ?? null;
    this.resetTokenHash = props.resetTokenHash ?? null;
    this.resetTokenExpiresAt = props.resetTokenExpiresAt ?? null;
    this.consumedAt = props.consumedAt ?? null;
    this.invalidatedAt = props.invalidatedAt ?? null;
    this.requestIp = props.requestIp ?? null;
    this.createdAt = props.createdAt;
  }

  isConsumed(): boolean {
    return this.consumedAt !== null;
  }

  isInvalidated(): boolean {
    return this.invalidatedAt !== null;
  }

  isExpired(now: Date): boolean {
    return now.getTime() >= this.expiresAt.getTime();
  }

  isVerified(): boolean {
    return this.verifiedAt !== null;
  }

  hasAttemptsRemaining(): boolean {
    return this.attempts < this.maxAttempts;
  }

  isUsable(now: Date): boolean {
    return (
      !this.isConsumed() &&
      !this.isInvalidated() &&
      !this.isExpired(now) &&
      !this.isVerified()
    );
  }

  isResetTokenValid(now: Date): boolean {
    if (this.isConsumed() || this.isInvalidated()) return false;
    if (!this.resetTokenHash || !this.resetTokenExpiresAt) return false;
    return now.getTime() < this.resetTokenExpiresAt.getTime();
  }

  hasExhaustedAttempts(): boolean {
    return this.attempts >= this.maxAttempts;
  }
}
