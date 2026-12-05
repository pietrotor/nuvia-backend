import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ConfirmPasswordResetDto } from '@application/auth/dto/confirm-password-reset.dto';
import { LoginDto } from '@application/auth/dto/login.dto';
import { RequestPasswordResetDto } from '@application/auth/dto/request-password-reset.dto';
import { VerifyPasswordResetCodeDto } from '@application/auth/dto/verify-password-reset-code.dto';
import { ConfirmPasswordResetUseCase } from '@application/auth/use-cases/confirm-password-reset.use-case';
import { LoginUseCase } from '@application/auth/use-cases/login.use-case';
import { RequestPasswordResetUseCase } from '@application/auth/use-cases/request-password-reset.use-case';
import { VerifyPasswordResetCodeUseCase } from '@application/auth/use-cases/verify-password-reset-code.use-case';
import { ChangeOwnPasswordDto } from '@application/users/dto/change-own-password.dto';
import { UpdateOwnProfileDto } from '@application/users/dto/update-own-profile.dto';
import { ChangeOwnPasswordUseCase } from '@application/users/use-cases/change-own-password.use-case';
import { UpdateOwnProfileUseCase } from '@application/users/use-cases/update-own-profile.use-case';
import { User } from '@domain/users/entities/user.entity';
import { Permission } from '@domain/users/value-objects/permission.vo';
import { Auth, GetUser } from '../common/decorators';
import { UserResponseDto } from '../users/dto/user-response.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { VerifyPasswordResetResponseDto } from './dto/verify-password-reset-response.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly updateOwnProfile: UpdateOwnProfileUseCase,
    private readonly changeOwnPassword: ChangeOwnPasswordUseCase,
    private readonly requestPasswordReset: RequestPasswordResetUseCase,
    private readonly verifyPasswordResetCode: VerifyPasswordResetCodeUseCase,
    private readonly confirmPasswordReset: ConfirmPasswordResetUseCase,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Logs in and returns the tenant token' })
  async login(
    @Body() dto: LoginDto,
    @Ip() ip: string,
  ): Promise<LoginResponseDto> {
    return LoginResponseDto.from(await this.loginUseCase.execute(dto, ip));
  }

  @Post('password-reset/request')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Requests a one-time password-reset code (always accepts; does not reveal whether the email exists)',
  })
  async requestReset(
    @Body() dto: RequestPasswordResetDto,
    @Ip() ip: string,
  ): Promise<void> {
    await this.requestPasswordReset.execute(dto, ip);
  }

  @Post('password-reset/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Verifies a password-reset code and returns a short-lived reset token',
  })
  async verifyReset(
    @Body() dto: VerifyPasswordResetCodeDto,
    @Ip() ip: string,
  ): Promise<VerifyPasswordResetResponseDto> {
    return VerifyPasswordResetResponseDto.from(
      await this.verifyPasswordResetCode.execute(dto, ip),
    );
  }

  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sets a new password using a verified reset token' })
  async confirmReset(
    @Body() dto: ConfirmPasswordResetDto,
    @Ip() ip: string,
  ): Promise<void> {
    await this.confirmPasswordReset.execute(dto, ip);
  }

  @Get('me')
  @Auth(Permission.TENANT_READ, Permission.TENANTS_ADMIN)
  @ApiOperation({ summary: 'Returns the authenticated user' })
  me(@GetUser() user: User): UserResponseDto {
    return UserResponseDto.from(user.toPublic());
  }

  @Patch('me')
  @Auth(Permission.TENANT_READ, Permission.TENANTS_ADMIN)
  @ApiOperation({
    summary: 'Updates the name and phone of the authenticated user',
  })
  async updateMe(
    @GetUser() user: User,
    @Body() dto: UpdateOwnProfileDto,
  ): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.updateOwnProfile.execute(user, dto));
  }

  @Post('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Auth(Permission.TENANT_READ, Permission.TENANTS_ADMIN)
  @ApiOperation({
    summary: 'Changes the password of the authenticated user',
  })
  async changePassword(
    @GetUser() user: User,
    @Body() dto: ChangeOwnPasswordDto,
    @Ip() ip: string,
  ): Promise<void> {
    await this.changeOwnPassword.execute(user, dto, ip);
  }
}
