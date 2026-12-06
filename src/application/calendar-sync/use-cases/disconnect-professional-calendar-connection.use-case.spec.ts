import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import { CalendarConnectionNotFoundError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import { CalendarAuthorizationPort } from '@domain/calendar-sync/ports/calendar-authorization.port';
import { CalendarConnectionRepository } from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';
import { ClockPort } from '@domain/common/ports/clock.port';
import { Professional } from '@domain/professionals/entities/professional.entity';
import { ProfessionalNotFoundError } from '@domain/professionals/exceptions/professional.exceptions';
import { ProfessionalRepository } from '@domain/professionals/repositories/professional.repository';

import { DisconnectProfessionalCalendarConnectionUseCase } from './disconnect-professional-calendar-connection.use-case';

const NOW = new Date('2026-12-05T12:00:00.000Z');

const connection = new CalendarConnection({
  id: 'conn-1',
  tenantId: 'tenant-1',
  professionalId: 'pro-1',
  provider: CalendarProvider.GOOGLE,
  accountEmail: 'doctor@gmail.com',
  calendarId: 'primary',
  credential: { ciphertext: 'sealed', keyVersion: 1 },
  status: CalendarConnectionStatus.ACTIVE,
  connectedByUserId: null,
  connectedAt: new Date('2026-11-01T00:00:00.000Z'),
});

describe('DisconnectProfessionalCalendarConnectionUseCase', () => {
  let professionals: jest.Mocked<Pick<ProfessionalRepository, 'findById'>>;
  let connections: jest.Mocked<
    Pick<CalendarConnectionRepository, 'findCurrentByProfessional' | 'save'>
  >;
  let authorization: jest.Mocked<Pick<CalendarAuthorizationPort, 'revoke'>>;
  let audit: jest.Mocked<Pick<AuditRecorder, 'record'>>;
  let useCase: DisconnectProfessionalCalendarConnectionUseCase;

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
    connections = {
      findCurrentByProfessional: jest.fn().mockResolvedValue(connection),
      save: jest.fn().mockImplementation((value) => Promise.resolve(value)),
    };
    authorization = { revoke: jest.fn().mockResolvedValue(undefined) };
    audit = { record: jest.fn().mockResolvedValue(undefined) };

    useCase = new DisconnectProfessionalCalendarConnectionUseCase(
      professionals as unknown as ProfessionalRepository,
      connections as unknown as CalendarConnectionRepository,
      authorization as unknown as CalendarAuthorizationPort,
      { now: () => NOW } as ClockPort,
      audit as unknown as AuditRecorder,
    );
  });

  it('moves the connection to revoked instead of deleting it', async () => {
    await useCase.execute('pro-1');

    const saved = connections.save.mock.calls[0][0];
    expect(saved.status).toBe(CalendarConnectionStatus.REVOKED);
    expect(saved.revokedAt).toEqual(NOW);
  });

  it('asks Google to drop the access and records the audit entry', async () => {
    await useCase.execute('pro-1');

    expect(authorization.revoke).toHaveBeenCalledWith(connection);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.PROFESSIONAL_CALENDAR_DISCONNECTED,
        entityId: 'pro-1',
      }),
    );
  });

  it('fails when the professional has no connected calendar', async () => {
    connections.findCurrentByProfessional.mockResolvedValue(null);

    await expect(useCase.execute('pro-1')).rejects.toBeInstanceOf(
      CalendarConnectionNotFoundError,
    );
    expect(connections.save).not.toHaveBeenCalled();
  });

  it('fails for a professional of another tenant', async () => {
    professionals.findById.mockResolvedValue(null);

    await expect(useCase.execute('pro-other')).rejects.toBeInstanceOf(
      ProfessionalNotFoundError,
    );
  });
});
