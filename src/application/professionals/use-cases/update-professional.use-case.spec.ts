import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { BranchProfessionalRepository } from '@domain/branches/repositories/branch-professional.repository';
import { BranchRepository } from '@domain/branches/repositories/branch.repository';
import { Professional } from '@domain/professionals/entities/professional.entity';
import { ProfessionalRepository } from '@domain/professionals/repositories/professional.repository';
import { UpdateProfessionalUseCase } from './update-professional.use-case';

const professional = (): Professional =>
  new Professional({
    id: 'p1',
    tenantId: 't1',
    name: 'Camila Rojas',
    specialty: 'Esteticista',
    bio: 'Diez años de experiencia',
    isActive: true,
  });

describe('UpdateProfessionalUseCase', () => {
  let repository: jest.Mocked<
    Pick<ProfessionalRepository, 'findById' | 'update'>
  >;
  let useCase: UpdateProfessionalUseCase;

  beforeEach(() => {
    repository = {
      findById: jest.fn().mockResolvedValue(professional()),
      update: jest.fn().mockResolvedValue(professional()),
    };
    useCase = new UpdateProfessionalUseCase(
      repository as unknown as ProfessionalRepository,
      {} as BranchRepository,
      {} as BranchProfessionalRepository,
      { record: jest.fn() } as unknown as AuditRecorder,
    );
  });

  // Keys, not toHaveBeenCalledWith: that one treats `undefined` as absent, which is the
  // exact bug being guarded against (a field copied as undefined is a field not saved).
  const patchSent = (): Record<string, unknown> =>
    repository.update.mock.calls[0][1] as Record<string, unknown>;

  it('saves specialty and bio, trimmed', async () => {
    await useCase.execute('p1', {
      specialty: '  Dermatología ',
      bio: ' Atiende desde 2015 ',
    });

    expect(patchSent().specialty).toBe('Dermatología');
    expect(patchSent().bio).toBe('Atiende desde 2015');
  });

  it('clears specialty and bio when they are blanked', async () => {
    await useCase.execute('p1', { specialty: '  ', bio: '' });

    expect(patchSent().specialty).toBeNull();
    expect(patchSent().bio).toBeNull();
  });

  it('leaves specialty and bio alone when the patch does not mention them', async () => {
    await useCase.execute('p1', { name: 'Camila R.' });

    expect(patchSent().specialty).toBeUndefined();
    expect(patchSent().bio).toBeUndefined();
  });
});
