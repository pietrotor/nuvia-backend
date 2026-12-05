import { VerificationChannel } from '../value-objects/verification-channel.vo';
import { VerificationPurpose } from '../value-objects/verification-purpose.vo';

export interface ScheduleVerificationCodeDeliveryInput {
  channel: VerificationChannel;
  purpose: VerificationPurpose;
  destination: string;
  recipientName: string;
  code: string;
  expiresInMinutes: number;
}

export interface SchedulePasswordChangedNoticeInput {
  destination: string;
  recipientName: string;
}

export interface AuthDeliverySchedulerPort {
  scheduleVerificationCodeDelivery(
    input: ScheduleVerificationCodeDeliveryInput,
  ): Promise<void>;

  schedulePasswordChangedNotice(
    input: SchedulePasswordChangedNoticeInput,
  ): Promise<void>;
}

export const AUTH_DELIVERY_SCHEDULER_PORT = 'AuthDeliverySchedulerPort';
