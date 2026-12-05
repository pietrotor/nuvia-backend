import { Module } from '@nestjs/common';

import { ConfirmPasswordResetUseCase } from '@application/auth/use-cases/confirm-password-reset.use-case';
import { LoginUseCase } from '@application/auth/use-cases/login.use-case';
import { RequestPasswordResetUseCase } from '@application/auth/use-cases/request-password-reset.use-case';
import { VerifyPasswordResetCodeUseCase } from '@application/auth/use-cases/verify-password-reset-code.use-case';
import { ChangeOwnPasswordUseCase } from '@application/users/use-cases/change-own-password.use-case';
import { UpdateOwnProfileUseCase } from '@application/users/use-cases/update-own-profile.use-case';
import { AuthController } from './auth.controller';

@Module({
  controllers: [AuthController],
  providers: [
    LoginUseCase,
    UpdateOwnProfileUseCase,
    ChangeOwnPasswordUseCase,
    RequestPasswordResetUseCase,
    VerifyPasswordResetCodeUseCase,
    ConfirmPasswordResetUseCase,
  ],
})
export class AuthModule {}
