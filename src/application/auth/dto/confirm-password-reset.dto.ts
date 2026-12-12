import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
} from '@application/common/dto/password.constraints';

export class ConfirmPasswordResetDto {
  @ApiProperty({ example: 'base64url-token' })
  @IsString()
  @MinLength(16)
  @MaxLength(128)
  resetToken: string;

  @ApiProperty({ example: 'OtraSecreta456' })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_PATTERN)
  newPassword: string;
}
