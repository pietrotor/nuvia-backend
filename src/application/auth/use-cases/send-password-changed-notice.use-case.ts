import { Inject, Injectable } from '@nestjs/common';

import {
  VERIFICATION_CODE_COPY_PORT,
  VerificationCodeCopyPort,
} from '@domain/auth/ports/verification-code-copy.port';
import { EMAIL_PORT, EmailPort } from '@domain/notifications/ports/email.port';

export interface SendPasswordChangedNoticeInput {
  destination: string;
  recipientName: string;
}

@Injectable()
export class SendPasswordChangedNoticeUseCase {
  constructor(
    @Inject(EMAIL_PORT)
    private readonly email: EmailPort,
    @Inject(VERIFICATION_CODE_COPY_PORT)
    private readonly copy: VerificationCodeCopyPort,
  ) {}

  async execute(input: SendPasswordChangedNoticeInput): Promise<void> {
    const rendered = this.copy.renderPasswordChangedEmail({
      recipientName: input.recipientName,
    });

    await this.email.send({
      to: input.destination,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: ['password-changed'],
    });
  }
}
