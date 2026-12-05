import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ErrorCode, InternalError } from '@domain/common/exceptions';
import {
  EmailPort,
  SendEmailInput,
} from '@domain/notifications/ports/email.port';

import { ConsoleEmailAdapter } from './console-email.adapter';
import { ResendEmailAdapter } from './resend-email.adapter';

@Injectable()
export class ConfiguredEmailAdapter implements EmailPort {
  constructor(
    private readonly config: ConfigService,
    private readonly console: ConsoleEmailAdapter,
    private readonly resend: ResendEmailAdapter,
  ) {}

  async send(input: SendEmailInput): Promise<void> {
    return this.driver().send(input);
  }

  private driver(): EmailPort {
    const provider = this.config.get<string>('EMAIL_PROVIDER', 'console');
    switch (provider) {
      case 'resend':
        return this.resend;
      case 'console':
        return this.console;
      default:
        throw new InternalError(ErrorCode.INTERNAL_ERROR, {
          reason: 'unknown_email_provider',
          provider,
        });
    }
  }
}
