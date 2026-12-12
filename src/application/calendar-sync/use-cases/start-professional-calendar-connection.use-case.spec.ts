import { PlanEntitlements } from '@application/subscriptions/services/plan-entitlements.service';
import { CalendarAuthorizationPort } from '@domain/calendar-sync/ports/calendar-authorization.port';
import { CalendarAuthorizationStatePort } from '@domain/calendar-sync/ports/calendar-authorization-state.port';
import { Professional } from '@domain/professionals/entities/professional.entity';
import { ProfessionalNotFoundError } from '@domain/professionals/exceptions/professional.exceptions';
import { ProfessionalRepository } from '@domain/professionals/repositories/professional.repository';
import { PlanFeatureNotAvailableError } from '@domain/subscriptions/exceptions/subscription.exceptions';
import { PlanFeature } from '@domain/subscriptions/value-objects/plan-config.vo';
import { TenantContextPort } from '@domain/tenants/ports/tenant-context.port';

import { StartProfessionalCalendarConnectionUseCase } from './start-professional-calendar-connection.use-case';

describe('StartProfessionalCalendarConnectionUseCase', () => {
  let professionals: jest.Mocked<Pick<ProfessionalRepository, 'findById'>>;
  let authorization: jest.Mocked<Pick<CalendarAuthorizationPort, 'consentUrl'>>;
  let states: jest.Mocked<Pick<CalendarAuthorizationStatePort, 'issue'>>;
  let entitlements: jest.Mocked<Pick<PlanEntitlements, 'assertFeatureEnabled'>>;
  let useCase: StartProfessionalCalendarConnectionUseCase;

  beforeEach(() => {
    professionals = {
      findById: jest.fn().mockResolvedValue(
        new Professional({
          id: 'pro-1',
          tenantId: 'tenant-1',
          name: 'Dra. Pérez',
          isActive: true,
        }),
      ),
    };
    authorization = {
      consentUrl: jest.fn().mockReturnValue('https://accounts.google.com/x'),
    };
    states = {
      issue: jest
        .fn()
        .mockResolvedValue({ state: 'state-1', codeChallenge: 'challenge-1' }),
    };
    entitlements = {
      assertFeatureEnabled: jest.fn().mockResolvedValue(undefined),
    };

    useCase = new StartProfessionalCalendarConnectionUseCase(
      professionals as unknown as ProfessionalRepository,
      authorization as unknown as CalendarAuthorizationPort,
      states as unknown as CalendarAuthorizationStatePort,
      { tenantId: 'tenant-1', userId: 'user-1' } as TenantContextPort,
      entitlements as unknown as PlanEntitlements,
    );
  });

  it('stores the tenant and user in the state and returns the consent url', async () => {
    const result = await useCase.execute('pro-1');

    expect(states.issue).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      professionalId: 'pro-1',
      userId: 'user-1',
    });
    expect(authorization.consentUrl).toHaveBeenCalledWith({
      state: 'state-1',
      codeChallenge: 'challenge-1',
    });
    expect(result).toEqual({
      authorizationUrl: 'https://accounts.google.com/x',
    });
  });

  it('does not start for a professional of another tenant', async () => {
    professionals.findById.mockResolvedValue(null);

    await expect(useCase.execute('pro-other')).rejects.toBeInstanceOf(
      ProfessionalNotFoundError,
    );
    expect(states.issue).not.toHaveBeenCalled();
  });

  it('does not start when the plan lacks calendar sync', async () => {
    entitlements.assertFeatureEnabled.mockRejectedValue(
      new PlanFeatureNotAvailableError('sincronización con Google Calendar'),
    );

    await expect(useCase.execute('pro-1')).rejects.toBeInstanceOf(
      PlanFeatureNotAvailableError,
    );
    expect(entitlements.assertFeatureEnabled).toHaveBeenCalledWith(
      PlanFeature.CALENDAR_SYNC,
    );
    expect(states.issue).not.toHaveBeenCalled();
  });
});
