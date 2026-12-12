import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { User } from '@domain/users/entities/user.entity';
import { CurrentPasswordIncorrectError } from '@domain/users/exceptions/user.exceptions';
import { PasswordHasherPort } from '@domain/users/ports/password-hasher.port';
import { UserRepository } from '@domain/users/repositories/user.repository';
import { Role } from '@domain/users/value-objects/role.vo';
import { ChangeOwnPasswordUseCase } from './change-own-password.use-case';

const user = (overrides: Partial<ConstructorParameters<typeof User>[0]> = {}) =>
  new User({
    id: 'user-1',
    tenantId: 'tenant-1',
    name: 'Ana',
    email: 'ana@ritmo.test',
    password: 'old-hash',
    role: Role.OWNER,
    isActive: true,
    ...overrides,
  });

describe('ChangeOwnPasswordUseCase', () => {
  const dto = { currentPassword: 'Secreta123', newPassword: 'OtraSecreta456' };

  let userRepository: jest.Mocked<Pick<UserRepository, 'updateOwnAccount'>>;
  let passwordHasher: jest.Mocked<PasswordHasherPort>;
  let audit: jest.Mocked<Pick<AuditRecorder, 'record'>>;
  let useCase: ChangeOwnPasswordUseCase;

  beforeEach(() => {
    userRepository = {
      updateOwnAccount: jest.fn().mockResolvedValue(user()),
    };
    passwordHasher = {
      compare: jest.fn().mockResolvedValue(true),
      hash: jest.fn().mockResolvedValue('new-hash'),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };

    useCase = new ChangeOwnPasswordUseCase(
      userRepository as unknown as UserRepository,
      passwordHasher,
      audit as unknown as AuditRecorder,
    );
  });

  it('stores the hash of the new password on the own account', async () => {
    await useCase.execute(user(), dto);

    expect(passwordHasher.compare).toHaveBeenCalledWith(
      'Secreta123',
      'old-hash',
    );
    expect(userRepository.updateOwnAccount).toHaveBeenCalledWith(
      'user-1',
      'tenant-1',
      { password: 'new-hash' },
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: AuditAction.USER_PASSWORD_CHANGED }),
    );
  });

  it('rejects a wrong current password without touching the account', async () => {
    passwordHasher.compare.mockResolvedValue(false);

    await expect(useCase.execute(user(), dto)).rejects.toThrow(
      CurrentPasswordIncorrectError,
    );
    expect(userRepository.updateOwnAccount).not.toHaveBeenCalled();
  });

  it('lets a superadmin change the password without a tenant', async () => {
    await useCase.execute(user({ tenantId: null, role: Role.SUPERADMIN }), dto);

    expect(userRepository.updateOwnAccount).toHaveBeenCalledWith(
      'user-1',
      null,
      { password: 'new-hash' },
    );
  });
});
