import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
} from '@application/common/dto/password.constraints';
import { DEFAULT_COUNTRY_CODE } from '@domain/common/value-objects/country-code.vo';
import { BusinessCategory } from '@domain/business-config/value-objects/business-category.vo';

export class TenantOwnerDto {
  @ApiProperty({ example: 'Ana Quiroga' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ example: 'ana@glow.bo' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Secreta123' })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_PATTERN)
  password: string;

  @ApiProperty({ example: '71234567', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class CreateTenantDto {
  @ApiProperty({ example: 'Estética Glow' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ example: DEFAULT_COUNTRY_CODE, required: false })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{2}$/)
  countryCode?: string;

  @ApiProperty({ example: 'America/La_Paz', required: false })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty({ example: 'estetica-glow', required: false })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug?: string;

  @ApiProperty({
    enum: BusinessCategory,
    required: false,
    description: 'Trade the agent is set up for. Defaults to a generic one',
  })
  @IsOptional()
  @IsEnum(BusinessCategory)
  businessCategory?: BusinessCategory;

  @ApiProperty({ type: TenantOwnerDto })
  @ValidateNested()
  @Type(() => TenantOwnerDto)
  owner: TenantOwnerDto;
}
