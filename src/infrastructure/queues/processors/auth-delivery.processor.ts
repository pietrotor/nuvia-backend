import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

import { DeliverVerificationCodeUseCase } from '@application/auth/use-cases/deliver-verification-code.use-case';
import { SendPasswordChangedNoticeUseCase } from '@application/auth/use-cases/send-password-changed-notice.use-case';
import { VerificationChannel } from '@domain/auth/value-objects/verification-channel.vo';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';
import {
  AUTH_DELIVERY_QUEUE,
  PASSWORD_CHANGED_NOTICE_JOB,
  VERIFICATION_CODE_SEND_JOB,
} from '../queue.constants';

export interface VerificationCodeSendJob {
  channel: VerificationChannel;
  purpose: VerificationPurpose;
  destination: string;
  recipientName: string;
  code: string;
  expiresInMinutes: number;
}

export interface PasswordChangedNoticeJob {
  destination: string;
  recipientName: string;
}

type AuthDeliveryJob = VerificationCodeSendJob | PasswordChangedNoticeJob;

@Processor(AUTH_DELIVERY_QUEUE, { concurrency: 4 })
export class AuthDeliveryProcessor extends WorkerHost {
  private readonly logger = new Logger(AuthDeliveryProcessor.name);

  constructor(
    private readonly deliverVerificationCode: DeliverVerificationCodeUseCase,
    private readonly sendPasswordChangedNotice: SendPasswordChangedNoticeUseCase,
  ) {
    super();
  }

  async process(job: Job<AuthDeliveryJob>): Promise<void> {
    switch (job.name) {
      case VERIFICATION_CODE_SEND_JOB:
        return this.deliverCode(job as Job<VerificationCodeSendJob>);
      case PASSWORD_CHANGED_NOTICE_JOB:
        return this.deliverNotice(job as Job<PasswordChangedNoticeJob>);
      default:
        this.logger.warn(`Ignored unknown job ${job.name}`);
    }
  }

  private async deliverCode(job: Job<VerificationCodeSendJob>): Promise<void> {
    this.logger.debug(
      `Delivering verification code via ${job.data.channel} to ${job.data.destination}`,
    );
    await this.deliverVerificationCode.execute(job.data);
  }

  private async deliverNotice(
    job: Job<PasswordChangedNoticeJob>,
  ): Promise<void> {
    await this.sendPasswordChangedNotice.execute(job.data);
  }
}
