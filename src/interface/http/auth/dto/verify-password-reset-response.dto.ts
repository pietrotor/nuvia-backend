import { ApiProperty } from '@nestjs/swagger';

import { VerifyPasswordResetCodeResult } from '@application/auth/use-cases/verify-password-reset-code.use-case';

export class VerifyPasswordResetResponseDto {
  @ApiProperty()
  resetToken: string;

  @ApiProperty()
  expiresAt: string;

  static from(
    result: VerifyPasswordResetCodeResult,
  ): VerifyPasswordResetResponseDto {
    const dto = new VerifyPasswordResetResponseDto();
    dto.resetToken = result.resetToken;
    dto.expiresAt = result.expiresAt.toISOString();
    return dto;
  }
}
