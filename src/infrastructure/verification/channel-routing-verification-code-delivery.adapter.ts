import { Inject, Injectable } from '@nestjs/common';

import {
  VERIFICATION_CODE_COPY_PORT,
  VerificationCodeCopyPort,
} from '@domain/auth/ports/verification-code-copy.port';
import {
  VerificationCodeDeliveryInput,
  VerificationCodeDeliveryPort,
} from '@domain/auth/ports/verification-code-delivery.port';
import { VerificationChannel } from '@domain/auth/value-objects/verification-channel.vo';
import { ErrorCode, InternalError } from '@domain/common/exceptions';
import { EMAIL_PORT, EmailPort } from '@domain/notifications/ports/email.port';

@Injectable()
export class ChannelRoutingVerificationCodeDeliveryAdapter
  implements VerificationCodeDeliveryPort
{
  constructor(
    @Inject(EMAIL_PORT)
    private readonly email: EmailPort,
    @Inject(VERIFICATION_CODE_COPY_PORT)
    private readonly copy: VerificationCodeCopyPort,
  ) {}

  async deliver(input: VerificationCodeDeliveryInput): Promise<void> {
    switch (input.channel) {
      case VerificationChannel.EMAIL:
        return this.deliverEmail(input);
      case VerificationChannel.WHATSAPP:
        throw new InternalError(ErrorCode.INTERNAL_ERROR, {
          reason: 'verification_channel_not_implemented',
          channel: input.channel,
        });
      default:
        throw new InternalError(ErrorCode.INTERNAL_ERROR, {
          reason: 'unknown_verification_channel',
        });
    }
  }

  private async deliverEmail(
    input: VerificationCodeDeliveryInput,
  ): Promise<void> {
    const rendered = this.copy.renderEmail({
      purpose: input.purpose,
      recipientName: input.recipientName,
      code: input.code,
      expiresInMinutes: input.expiresInMinutes,
    });

    await this.email.send({
      to: input.destination,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: ['verification-code', input.purpose],
    });
  }
}
