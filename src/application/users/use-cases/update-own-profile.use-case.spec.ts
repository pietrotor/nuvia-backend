import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { PhoneNumberService } from '@application/common/services/phone-number.service';
import { TenantCountryService } from '@application/common/services/tenant-country.service';
import { User } from '@domain/users/entities/user.entity';
import { UserRepository } from '@domain/users/repositories/user.repository';
import { Role } from '@domain/users/value-objects/role.vo';
import { UpdateOwnProfileUseCase } from './update-own-profile.use-case';

const user = (overrides: Partial<ConstructorParameters<typeof User>[0]> = {}) =>
  new User({
    id: 'user-1',
    tenantId: 'tenant-1',
    name: 'Ana',
    email: 'ana@ritmo.test',
    password: 'hash',
    role: Role.OWNER,
    isActive: true,
    ...overrides,
  });

describe('UpdateOwnProfileUseCase', () => {
  let userRepository: jest.Mocked<Pick<UserRepository, 'updateOwnAccount'>>;
  let tenantCountry: jest.Mocked<
    Pick<TenantCountryService, 'getCurrentCountryCode'>
  >;
  let useCase: UpdateOwnProfileUseCase;

  beforeEach(() => {
    userRepository = {
      updateOwnAccount: jest.fn().mockResolvedValue(user({ name: 'Ana Paz' })),
    };
    tenantCountry = {
      getCurrentCountryCode: jest.fn().mockResolvedValue('BO'),
    };

    useCase = new UpdateOwnProfileUseCase(
      userRepository as unknown as UserRepository,
      { record: jest.fn() } as unknown as AuditRecorder,
      new PhoneNumberService(),
      tenantCountry as unknown as TenantCountryService,
    );
  });

  it('updates the trimmed name on the own account', async () => {
    const result = await useCase.execute(user(), { name: '  Ana Paz ' });

    expect(userRepository.updateOwnAccount).toHaveBeenCalledWith(
      'user-1',
      'tenant-1',
      { name: 'Ana Paz', phone: undefined },
    );
    expect(result.name).toBe('Ana Paz');
  });

  it('answers with the user as is when nothing was sent', async () => {
    const result = await useCase.execute(user(), {});

    expect(userRepository.updateOwnAccount).not.toHaveBeenCalled();
    expect(result.name).toBe('Ana');
  });

  it('does not ask a superadmin for a business country', async () => {
    await useCase.execute(user({ tenantId: null, role: Role.SUPERADMIN }), {
      phone: '71234567',
    });

    expect(tenantCountry.getCurrentCountryCode).not.toHaveBeenCalled();
    expect(userRepository.updateOwnAccount).toHaveBeenCalledWith(
      'user-1',
      null,
      { name: undefined, phone: '+59171234567' },
    );
  });
});
