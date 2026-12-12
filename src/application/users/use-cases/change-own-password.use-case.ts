import { Inject, Injectable } from '@nestjs/common';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { User } from '@domain/users/entities/user.entity';
import {
  CurrentPasswordIncorrectError,
  UserNotFoundError,
} from '@domain/users/exceptions/user.exceptions';
import {
  PASSWORD_HASHER_PORT,
  PasswordHasherPort,
} from '@domain/users/ports/password-hasher.port';
import {
  USER_REPOSITORY,
  UserRepository,
} from '@domain/users/repositories/user.repository';

import { ChangeOwnPasswordDto } from '../dto/change-own-password.dto';

@Injectable()
export class ChangeOwnPasswordUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
    @Inject(PASSWORD_HASHER_PORT)
    private readonly passwordHasher: PasswordHasherPort,
    private readonly audit: AuditRecorder,
  ) {}

  async execute(
    user: User,
    dto: ChangeOwnPasswordDto,
    ip?: string,
  ): Promise<void> {
    const matches = await this.passwordHasher.compare(
      dto.currentPassword,
      user.password,
    );
    if (!matches) throw new CurrentPasswordIncorrectError();

    const password = await this.passwordHasher.hash(dto.newPassword);
    const updated = await this.userRepository.updateOwnAccount(
      user.id,
      user.tenantId,
      { password },
    );
    if (!updated) throw new UserNotFoundError(user.id);

    await this.audit.record({
      action: AuditAction.USER_PASSWORD_CHANGED,
      entity: 'user',
      entityId: user.id,
      tenantId: user.tenantId,
      userId: user.id,
      ip,
    });
  }
}
