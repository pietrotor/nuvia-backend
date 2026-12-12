import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

import { OWNER_TEXT_LIMITS } from '@domain/agent/prompt/owner-text';
import { WeeklyHoursDto } from '@application/common/dto/weekly-hours.dto';

export class CreateProfessionalDto {
  @ApiProperty({ example: 'Camila Rojas' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name: string;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'Dermatología',
    description: 'Short label shown to the agent in its catalog',
  })
  @IsOptional()
  @IsString()
  @MaxLength(OWNER_TEXT_LIMITS.professionalSpecialty)
  specialty?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    description: 'Background the agent may mention about the professional',
  })
  @IsOptional()
  @IsString()
  @MaxLength(OWNER_TEXT_LIMITS.professionalBio)
  bio?: string | null;

  @ApiProperty({
    type: WeeklyHoursDto,
    description:
      'Assigned to the primary branch (branch_professionals). Hours no longer live on the professional row.',
  })
  @ValidateNested()
  @Type(() => WeeklyHoursDto)
  weeklyHours: WeeklyHoursDto;

  @ApiProperty({ default: true, required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
