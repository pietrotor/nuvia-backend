import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

import { ErrorCode, InternalError } from '@domain/common/exceptions';
import {
  EmailPort,
  SendEmailInput,
} from '@domain/notifications/ports/email.port';

@Injectable()
export class ResendEmailAdapter implements EmailPort {
  private readonly logger = new Logger(ResendEmailAdapter.name);

  constructor(private readonly config: ConfigService) {}

  async send(input: SendEmailInput): Promise<void> {
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    const from = this.config.get<string>('EMAIL_FROM')?.trim();
    if (!apiKey || !from) {
      throw new InternalError(ErrorCode.INTERNAL_ERROR, {
        reason: 'email_not_configured',
      });
    }

    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      tags: input.tags?.map((name) => ({ name, value: 'true' })),
    });

    if (error) {
      this.logger.error(`Resend rejected email: ${error.message}`);
      throw new InternalError(ErrorCode.INTERNAL_ERROR, {
        reason: 'email_provider_error',
      });
    }
  }
}
