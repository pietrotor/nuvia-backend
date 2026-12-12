import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength } from 'class-validator';

export class RequestPasswordResetDto {
  @ApiProperty({ example: 'ana@ritmo.test' })
  @IsString()
  @IsEmail()
  @MaxLength(255)
  email: string;
}
