import { Inject, Injectable } from '@nestjs/common';

import {
  VERIFICATION_CODE_DELIVERY_PORT,
  VerificationCodeDeliveryInput,
  VerificationCodeDeliveryPort,
} from '@domain/auth/ports/verification-code-delivery.port';

@Injectable()
export class DeliverVerificationCodeUseCase {
  constructor(
    @Inject(VERIFICATION_CODE_DELIVERY_PORT)
    private readonly delivery: VerificationCodeDeliveryPort,
  ) {}

  async execute(input: VerificationCodeDeliveryInput): Promise<void> {
    await this.delivery.deliver(input);
  }
}
