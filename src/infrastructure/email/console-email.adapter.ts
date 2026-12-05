import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  RUNTIME_ENVIRONMENT_PORT,
  RuntimeEnvironmentPort,
} from '@domain/common/ports/runtime-environment.port';
import { ErrorCode, InternalError } from '@domain/common/exceptions';
import {
  EmailPort,
  SendEmailInput,
} from '@domain/notifications/ports/email.port';

@Injectable()
export class ConsoleEmailAdapter implements EmailPort {
  private readonly logger = new Logger(ConsoleEmailAdapter.name);

  constructor(
    @Inject(RUNTIME_ENVIRONMENT_PORT)
    private readonly runtime: RuntimeEnvironmentPort,
  ) {}

  async send(input: SendEmailInput): Promise<void> {
    if (this.runtime.isProduction()) {
      throw new InternalError(ErrorCode.INTERNAL_ERROR, {
        reason: 'console_email_forbidden_in_production',
      });
    }

    this.logger.log(
      [
        `Console email → ${maskEmail(input.to)}`,
        `subject: ${input.subject}`,
        input.text,
      ].join('\n'),
    );
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}
