import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import { CalendarConnectionRepository } from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';
import { Professional } from '@domain/professionals/entities/professional.entity';
import { ProfessionalNotFoundError } from '@domain/professionals/exceptions/professional.exceptions';
import { ProfessionalRepository } from '@domain/professionals/repositories/professional.repository';

import { GetProfessionalCalendarConnectionUseCase } from './get-professional-calendar-connection.use-case';

describe('GetProfessionalCalendarConnectionUseCase', () => {
  let professionals: jest.Mocked<Pick<ProfessionalRepository, 'findById'>>;
  let connections: jest.Mocked<
    Pick<CalendarConnectionRepository, 'findCurrentByProfessional'>
  >;
  let useCase: GetProfessionalCalendarConnectionUseCase;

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
    connections = { findCurrentByProfessional: jest.fn() };
    useCase = new GetProfessionalCalendarConnectionUseCase(
      professionals as unknown as ProfessionalRepository,
      connections as unknown as CalendarConnectionRepository,
    );
  });

  it('reports a professional without a calendar as not connected', async () => {
    connections.findCurrentByProfessional.mockResolvedValue(null);

    expect(await useCase.execute('pro-1')).toEqual({
      connected: false,
      status: null,
      accountEmail: null,
      connectedAt: null,
      lastErrorCode: null,
    });
  });

  it('exposes the account and status but never the credential', async () => {
    connections.findCurrentByProfessional.mockResolvedValue(
      new CalendarConnection({
        id: 'conn-1',
        tenantId: 'tenant-1',
        professionalId: 'pro-1',
        provider: CalendarProvider.GOOGLE,
        accountEmail: 'doctor@gmail.com',
        calendarId: 'primary',
        credential: { ciphertext: 'sealed', keyVersion: 1 },
        status: CalendarConnectionStatus.REAUTH_REQUIRED,
        connectedByUserId: null,
        connectedAt: new Date('2026-11-01T00:00:00.000Z'),
        lastErrorCode: 'CALENDAR_AUTHORIZATION_REVOKED',
      }),
    );

    const view = await useCase.execute('pro-1');

    expect(view).toEqual({
      connected: true,
      status: CalendarConnectionStatus.REAUTH_REQUIRED,
      accountEmail: 'doctor@gmail.com',
      connectedAt: new Date('2026-11-01T00:00:00.000Z'),
      lastErrorCode: 'CALENDAR_AUTHORIZATION_REVOKED',
    });
    expect(JSON.stringify(view)).not.toContain('sealed');
  });

  it('fails for a professional of another tenant', async () => {
    professionals.findById.mockResolvedValue(null);

    await expect(useCase.execute('pro-other')).rejects.toBeInstanceOf(
      ProfessionalNotFoundError,
    );
  });
});
