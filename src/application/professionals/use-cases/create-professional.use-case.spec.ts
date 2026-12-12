import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { PlanEntitlements } from '@application/subscriptions/services/plan-entitlements.service';
import { BranchProfessionalRepository } from '@domain/branches/repositories/branch-professional.repository';
import { BranchRepository } from '@domain/branches/repositories/branch.repository';
import { Professional } from '@domain/professionals/entities/professional.entity';
import {
  CreateProfessionalData,
  ProfessionalRepository,
} from '@domain/professionals/repositories/professional.repository';
import { CreateProfessionalUseCase } from './create-professional.use-case';

const weeklyHours = {
  mon: { start: '09:00', end: '18:00' },
  tue: null,
  wed: null,
  thu: null,
  fri: null,
  sat: null,
  sun: null,
};

describe('CreateProfessionalUseCase', () => {
  let repository: jest.Mocked<Pick<ProfessionalRepository, 'create'>>;
  let useCase: CreateProfessionalUseCase;

  beforeEach(() => {
    repository = {
      create: jest.fn((data: CreateProfessionalData) =>
        Promise.resolve(
          new Professional({
            id: 'p1',
            tenantId: 't1',
            ...data,
            isActive: data.isActive ?? true,
          }),
        ),
      ),
    };
    useCase = new CreateProfessionalUseCase(
      repository as unknown as ProfessionalRepository,
      {
        findPrimary: jest.fn().mockResolvedValue({ id: 'b1' }),
      } as unknown as BranchRepository,
      {
        upsert: jest.fn().mockResolvedValue(undefined),
      } as unknown as BranchProfessionalRepository,
      { record: jest.fn() } as unknown as AuditRecorder,
      {
        assertWithinCap: jest.fn().mockResolvedValue(undefined),
      } as unknown as PlanEntitlements,
    );
  });

  it('saves specialty and bio, and returns them', async () => {
    const created = await useCase.execute({
      name: ' Camila Rojas ',
      specialty: ' Dermatología ',
      bio: ' Atiende desde 2015 ',
      weeklyHours,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Camila Rojas',
        specialty: 'Dermatología',
        bio: 'Atiende desde 2015',
      }),
    );
    expect(created.specialty).toBe('Dermatología');
    expect(created.bio).toBe('Atiende desde 2015');
  });

  it('stores null, not an empty string, when they are left blank', async () => {
    await useCase.execute({
      name: 'Camila Rojas',
      specialty: '  ',
      weeklyHours,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ specialty: null, bio: null }),
    );
  });
});
