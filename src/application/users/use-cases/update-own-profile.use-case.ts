import { Inject, Injectable } from '@nestjs/common';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { PhoneNumberService } from '@application/common/services/phone-number.service';
import { TenantCountryService } from '@application/common/services/tenant-country.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { DEFAULT_COUNTRY_CODE } from '@domain/common/value-objects/country-code.vo';
import { PublicUser, User } from '@domain/users/entities/user.entity';
import { UserNotFoundError } from '@domain/users/exceptions/user.exceptions';
import {
  USER_REPOSITORY,
  UserRepository,
} from '@domain/users/repositories/user.repository';

import { UpdateOwnProfileDto } from '../dto/update-own-profile.dto';

@Injectable()
export class UpdateOwnProfileUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: UserRepository,
    private readonly audit: AuditRecorder,
    private readonly phoneNumbers: PhoneNumberService,
    private readonly tenantCountry: TenantCountryService,
  ) {}

  async execute(user: User, dto: UpdateOwnProfileDto): Promise<PublicUser> {
    const phone =
      dto.phone === undefined
        ? undefined
        : this.phoneNumbers.resolvePhoneForWrite(
            dto.phone,
            user.phone,
            await this.countryOf(user),
          );
    const name = dto.name?.trim();
    if (name === undefined && phone === undefined) return user.toPublic();

    const updated = await this.userRepository.updateOwnAccount(
      user.id,
      user.tenantId,
      { name, phone },
    );
    if (!updated) throw new UserNotFoundError(user.id);

    await this.audit.record({
      action: AuditAction.USER_UPDATED,
      entity: 'user',
      entityId: user.id,
      tenantId: user.tenantId,
      userId: user.id,
      before: { name: user.name, phone: user.phone },
      after: { name: updated.name, phone: updated.phone },
    });

    return updated.toPublic();
  }

  private countryOf(user: User): Promise<string> {
    return user.tenantId
      ? this.tenantCountry.getCurrentCountryCode()
      : Promise.resolve(DEFAULT_COUNTRY_CODE);
  }
}
