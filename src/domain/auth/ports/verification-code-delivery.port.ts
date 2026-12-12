import { VerificationChannel } from '../value-objects/verification-channel.vo';
import { VerificationPurpose } from '../value-objects/verification-purpose.vo';

export interface VerificationCodeDeliveryInput {
  channel: VerificationChannel;
  purpose: VerificationPurpose;
  destination: string;
  recipientName: string;
  code: string;
  expiresInMinutes: number;
}

export interface VerificationCodeDeliveryPort {
  deliver(input: VerificationCodeDeliveryInput): Promise<void>;
}

export const VERIFICATION_CODE_DELIVERY_PORT = 'VerificationCodeDeliveryPort';
