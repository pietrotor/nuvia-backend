import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';

import {
  AuthDeliverySchedulerPort,
  SchedulePasswordChangedNoticeInput,
  ScheduleVerificationCodeDeliveryInput,
} from '@domain/auth/ports/auth-delivery-scheduler.port';
import {
  AUTH_DELIVERY_QUEUE,
  PASSWORD_CHANGED_NOTICE_JOB,
  VERIFICATION_CODE_SEND_JOB,
} from './queue.constants';
import {
  PasswordChangedNoticeJob,
  VerificationCodeSendJob,
} from './processors/auth-delivery.processor';

const SENSITIVE_JOB_OPTS = {
  removeOnComplete: true as const,
  removeOnFail: true as const,
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 2_000 },
};

@Injectable()
export class BullAuthDeliverySchedulerAdapter
  implements AuthDeliverySchedulerPort
{
  constructor(
    @InjectQueue(AUTH_DELIVERY_QUEUE)
    private readonly queue: Queue<
      VerificationCodeSendJob | PasswordChangedNoticeJob
    >,
  ) {}

  async scheduleVerificationCodeDelivery(
    input: ScheduleVerificationCodeDeliveryInput,
  ): Promise<void> {
    const payload: VerificationCodeSendJob = {
      channel: input.channel,
      purpose: input.purpose,
      destination: input.destination,
      recipientName: input.recipientName,
      code: input.code,
      expiresInMinutes: input.expiresInMinutes,
    };

    await this.queue.add(
      VERIFICATION_CODE_SEND_JOB,
      payload,
      SENSITIVE_JOB_OPTS,
    );
  }

  async schedulePasswordChangedNotice(
    input: SchedulePasswordChangedNoticeInput,
  ): Promise<void> {
    const payload: PasswordChangedNoticeJob = {
      destination: input.destination,
      recipientName: input.recipientName,
    };

    await this.queue.add(
      PASSWORD_CHANGED_NOTICE_JOB,
      payload,
      SENSITIVE_JOB_OPTS,
    );
  }
}
