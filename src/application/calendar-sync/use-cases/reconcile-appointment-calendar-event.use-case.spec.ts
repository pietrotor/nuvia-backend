import {
  Appointment,
  AppointmentStatus,
} from '@domain/appointments/entities/appointment.entity';
import {
  AppointmentView,
  AppointmentViewRepository,
} from '@domain/appointments/repositories/appointment-view.repository';
import { Branch } from '@domain/branches/entities/branch.entity';
import { BranchRepository } from '@domain/branches/repositories/branch.repository';
import { BusinessCategory } from '@domain/business-config/value-objects/business-category.vo';
import { BusinessConfigRepository } from '@domain/business-config/repositories/business-config.repository';
import { AppointmentCalendarEvent } from '@domain/calendar-sync/entities/appointment-calendar-event.entity';
import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import {
  CalendarAuthorizationRevokedError,
  CalendarProviderUnavailableError,
} from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import { CalendarEventCopyPort } from '@domain/calendar-sync/ports/calendar-event-copy.port';
import { ExternalCalendarPort } from '@domain/calendar-sync/ports/external-calendar.port';
import { AppointmentCalendarEventRepository } from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import { CalendarConnectionRepository } from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CALENDAR_SYNC_BACKOFF_BASE_MS } from '@domain/calendar-sync/services/calendar-sync-limits';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';
import { ClockPort } from '@domain/common/ports/clock.port';
import { LoggerPort } from '@domain/common/ports/logger.port';
import { Currency } from '@domain/common/value-objects/currency.vo';
import { Money } from '@domain/common/value-objects/money.vo';
import { Tenant } from '@domain/tenants/entities/tenant.entity';
import { TenantRepository } from '@domain/tenants/repositories/tenant.repository';
import { TenantStatus } from '@domain/tenants/value-objects/tenant-status.vo';

import { ReconcileAppointmentCalendarEventUseCase } from './reconcile-appointment-calendar-event.use-case';

const NOW = new Date('2026-12-05T12:00:00.000Z');
const EVENT_ID = '3cb5f2baf01f4a56920b0bc8ceae53dc';

const connection = (
  id: string,
  professionalId: string,
  status = CalendarConnectionStatus.ACTIVE,
) =>
  new CalendarConnection({
    id,
    tenantId: 'tenant-1',
    professionalId,
    provider: CalendarProvider.GOOGLE,
    accountEmail: `${professionalId}@gmail.com`,
    calendarId: 'primary',
    credential: { ciphertext: 'sealed', keyVersion: 1 },
    status,
    connectedByUserId: null,
    connectedAt: NOW,
    lastErrorCode:
      status === CalendarConnectionStatus.REAUTH_REQUIRED
        ? 'CALENDAR_AUTHORIZATION_REVOKED'
        : null,
  });

const viewOf = (
  status: AppointmentStatus,
  professionalId = 'pro-1',
): AppointmentView => ({
  appointment: new Appointment({
    id: '3cb5f2ba-f01f-4a56-920b-0bc8ceae53dc',
    tenantId: 'tenant-1',
    branchId: 'branch-1',
    clientId: 'client-1',
    professionalId,
    serviceId: 'service-1',
    startsAt: new Date('2026-12-10T14:00:00.000Z'),
    endsAt: new Date('2026-12-10T14:30:00.000Z'),
    status,
    price: Money.of('150.00', Currency.BOB),
  }),
  client: { id: 'client-1', name: 'Ana Rojas', phoneE164: '+59170000001' },
  bookingContact: { id: 'client-1', name: 'Ana Rojas', phoneE164: null },
  professional: { id: professionalId, name: 'Dra. Pérez' },
  service: {
    id: 'service-1',
    name: 'Consulta general',
    durationMinutes: 30,
    price: Money.of('150.00', Currency.BOB),
    requiresDeposit: false,
  },
});

const row = (
  overrides: Partial<
    ConstructorParameters<typeof AppointmentCalendarEvent>[0]
  > = {},
) =>
  new AppointmentCalendarEvent({
    id: 'row-1',
    tenantId: 'tenant-1',
    appointmentId: '3cb5f2ba-f01f-4a56-920b-0bc8ceae53dc',
    connectionId: null,
    professionalId: null,
    externalCalendarId: null,
    externalEventId: null,
    requestedVersion: 2,
    syncedVersion: 1,
    attemptCount: 0,
    nextAttemptAt: NOW,
    leaseUntil: null,
    parkedAt: null,
    lastErrorCode: null,
    syncedAt: null,
    ...overrides,
  });

const syncedRow = (connectionId: string, professionalId: string) =>
  row({
    connectionId,
    professionalId,
    externalCalendarId: 'primary',
    externalEventId: EVENT_ID,
  });

describe('ReconcileAppointmentCalendarEventUseCase', () => {
  let events: jest.Mocked<
    Pick<
      AppointmentCalendarEventRepository,
      'findById' | 'markSynced' | 'recordFailure' | 'park'
    >
  >;
  let connections: jest.Mocked<
    Pick<
      CalendarConnectionRepository,
      'findById' | 'findCurrentByProfessional' | 'save'
    >
  >;
  let views: jest.Mocked<Pick<AppointmentViewRepository, 'findById'>>;
  let calendar: jest.Mocked<ExternalCalendarPort>;
  let copy: jest.Mocked<CalendarEventCopyPort>;
  let businessConfigs: { findByTenant: jest.Mock };
  let logger: jest.Mocked<Pick<LoggerPort, 'warn' | 'error'>>;
  let useCase: ReconcileAppointmentCalendarEventUseCase;

  const known = new Map<string, CalendarConnection>();
  const professionalsCalendar = new Map<string, CalendarConnection>();
  const register = (value: CalendarConnection) => {
    known.set(value.id, value);
    professionalsCalendar.set(value.professionalId, value);
  };

  beforeEach(() => {
    known.clear();
    professionalsCalendar.clear();

    events = {
      findById: jest.fn().mockResolvedValue(row()),
      markSynced: jest.fn().mockResolvedValue(undefined),
      recordFailure: jest.fn().mockResolvedValue(undefined),
      park: jest.fn().mockResolvedValue(undefined),
    };
    connections = {
      findById: jest.fn(async (id: string) => known.get(id) ?? null),
      findCurrentByProfessional: jest.fn(
        async (id: string) => professionalsCalendar.get(id) ?? null,
      ),
      save: jest.fn(async (value: CalendarConnection) => value),
    };
    views = {
      findById: jest
        .fn()
        .mockResolvedValue(viewOf(AppointmentStatus.CONFIRMED)),
    };
    calendar = {
      upsertEvent: jest
        .fn()
        .mockResolvedValue({ calendarId: 'primary', eventId: EVENT_ID }),
      cancelEvent: jest.fn().mockResolvedValue(undefined),
    };
    copy = {
      title: jest.fn().mockReturnValue('title'),
      description: jest.fn().mockReturnValue('description'),
    };
    businessConfigs = {
      findByTenant: jest
        .fn()
        .mockResolvedValue({ businessCategory: BusinessCategory.MEDICAL }),
    };
    logger = { warn: jest.fn(), error: jest.fn() };

    register(connection('conn-1', 'pro-1'));

    useCase = new ReconcileAppointmentCalendarEventUseCase(
      events as unknown as AppointmentCalendarEventRepository,
      connections as unknown as CalendarConnectionRepository,
      views as unknown as AppointmentViewRepository,
      {
        findById: jest.fn().mockResolvedValue(
          new Branch({
            id: 'branch-1',
            tenantId: 'tenant-1',
            name: 'Centro',
            slug: 'centro',
            address: null,
            mapsUrl: null,
            phone: null,
            weeklyHours: {} as Branch['weeklyHours'],
            timezone: null,
            isPrimary: true,
            isActive: true,
          }),
        ),
      } as unknown as BranchRepository,
      {
        findById: jest.fn().mockResolvedValue(
          new Tenant({
            id: 'tenant-1',
            name: 'Clínica',
            status: TenantStatus.ACTIVE,
            timezone: 'America/La_Paz',
          }),
        ),
      } as unknown as TenantRepository,
      businessConfigs as unknown as BusinessConfigRepository,
      copy,
      calendar,
      { now: () => NOW } as ClockPort,
      logger as unknown as LoggerPort,
    );
  });

  it('creates the event in the calendar of the professional', async () => {
    const outcome = await useCase.execute('row-1');

    expect(outcome).toBe('synced');
    expect(calendar.upsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'conn-1' }),
      expect.objectContaining({
        eventId: EVENT_ID,
        summary: 'title',
        timeZone: 'America/La_Paz',
        status: 'confirmed',
      }),
    );
    expect(events.markSynced).toHaveBeenCalledWith({
      id: 'row-1',
      version: 2,
      location: {
        connectionId: 'conn-1',
        professionalId: 'pro-1',
        externalCalendarId: 'primary',
        externalEventId: EVENT_ID,
      },
      now: NOW,
    });
  });

  it('writes the description with the business word for the person served', async () => {
    await useCase.execute('row-1');

    expect(copy.description).toHaveBeenCalledWith(
      expect.objectContaining({ clientTerm: 'paciente' }),
    );
  });

  it('marks an appointment waiting for its deposit as tentative', async () => {
    views.findById.mockResolvedValue(viewOf(AppointmentStatus.PENDING_DEPOSIT));

    await useCase.execute('row-1');

    expect(calendar.upsertEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: 'tentative' }),
    );
  });

  it('syncs the version that was requested when the work started', async () => {
    events.findById.mockResolvedValue(row({ requestedVersion: 7 }));

    await useCase.execute('row-1');

    expect(events.markSynced).toHaveBeenCalledWith(
      expect.objectContaining({ version: 7 }),
    );
  });

  it.each([
    ['already synced', row({ requestedVersion: 1, syncedVersion: 1 })],
    ['parked', row({ parkedAt: NOW })],
    ['missing', null],
  ])('does nothing for a row that is %s', async (_label, value) => {
    events.findById.mockResolvedValue(value);

    expect(await useCase.execute('row-1')).toBe('skipped');
    expect(calendar.upsertEvent).not.toHaveBeenCalled();
    expect(events.markSynced).not.toHaveBeenCalled();
  });

  it('removes the event when the appointment is cancelled', async () => {
    events.findById.mockResolvedValue(syncedRow('conn-1', 'pro-1'));
    views.findById.mockResolvedValue(viewOf(AppointmentStatus.CANCELLED));

    await useCase.execute('row-1');

    expect(calendar.cancelEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'conn-1' }),
      { calendarId: 'primary', eventId: EVENT_ID },
    );
    expect(calendar.upsertEvent).not.toHaveBeenCalled();
    expect(events.markSynced).toHaveBeenCalledWith(
      expect.objectContaining({
        location: expect.objectContaining({ externalEventId: null }),
      }),
    );
  });

  it('keeps a single event after a reschedule followed by a cancellation', async () => {
    events.findById.mockResolvedValue(
      row({
        ...syncedRow('conn-1', 'pro-1'),
        requestedVersion: 3,
        syncedVersion: 1,
      }),
    );
    views.findById.mockResolvedValue(viewOf(AppointmentStatus.CANCELLED));

    await useCase.execute('row-1');

    expect(calendar.upsertEvent).not.toHaveBeenCalled();
    expect(calendar.cancelEvent).toHaveBeenCalledTimes(1);
  });

  it.each([AppointmentStatus.RELEASED, AppointmentStatus.NO_SHOW])(
    'removes the event of a %s appointment',
    async (status) => {
      events.findById.mockResolvedValue(syncedRow('conn-1', 'pro-1'));
      views.findById.mockResolvedValue(viewOf(status));

      await useCase.execute('row-1');

      expect(calendar.cancelEvent).toHaveBeenCalled();
    },
  );

  it('does nothing in the calendar for a cancelled appointment that never had an event', async () => {
    views.findById.mockResolvedValue(viewOf(AppointmentStatus.CANCELLED));

    expect(await useCase.execute('row-1')).toBe('synced');
    expect(calendar.cancelEvent).not.toHaveBeenCalled();
    expect(calendar.upsertEvent).not.toHaveBeenCalled();
  });

  it('keeps the event of an attended appointment and updates its description', async () => {
    events.findById.mockResolvedValue(syncedRow('conn-1', 'pro-1'));
    views.findById.mockResolvedValue(viewOf(AppointmentStatus.ATTENDED));

    await useCase.execute('row-1');

    expect(calendar.cancelEvent).not.toHaveBeenCalled();
    expect(copy.description).toHaveBeenCalledWith(
      expect.objectContaining({ attended: true }),
    );
    expect(calendar.upsertEvent).toHaveBeenCalled();
  });

  it('moves the event when the appointment changes professional', async () => {
    register(connection('conn-2', 'pro-2'));
    events.findById.mockResolvedValue(syncedRow('conn-1', 'pro-1'));
    views.findById.mockResolvedValue(
      viewOf(AppointmentStatus.CONFIRMED, 'pro-2'),
    );

    await useCase.execute('row-1');

    expect(calendar.cancelEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'conn-1' }),
      expect.anything(),
    );
    expect(calendar.upsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'conn-2' }),
      expect.anything(),
    );
    expect(events.markSynced).toHaveBeenCalledWith(
      expect.objectContaining({
        location: expect.objectContaining({
          connectionId: 'conn-2',
          professionalId: 'pro-2',
        }),
      }),
    );
  });

  it('removes the old event when the new professional has no calendar', async () => {
    events.findById.mockResolvedValue(syncedRow('conn-1', 'pro-1'));
    views.findById.mockResolvedValue(
      viewOf(AppointmentStatus.CONFIRMED, 'pro-without-calendar'),
    );

    await useCase.execute('row-1');

    expect(calendar.cancelEvent).toHaveBeenCalled();
    expect(calendar.upsertEvent).not.toHaveBeenCalled();
    expect(events.markSynced).toHaveBeenCalled();
  });

  it('still reaches the new professional when the old calendar expired', async () => {
    register(connection('conn-2', 'pro-2'));
    known.set(
      'conn-1',
      connection('conn-1', 'pro-1', CalendarConnectionStatus.REAUTH_REQUIRED),
    );
    events.findById.mockResolvedValue(syncedRow('conn-1', 'pro-1'));
    views.findById.mockResolvedValue(
      viewOf(AppointmentStatus.CONFIRMED, 'pro-2'),
    );

    expect(await useCase.execute('row-1')).toBe('synced');
    expect(calendar.cancelEvent).not.toHaveBeenCalled();
    expect(calendar.upsertEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'conn-2' }),
      expect.anything(),
    );
  });

  it('writes nothing when the professional has no calendar', async () => {
    professionalsCalendar.clear();

    expect(await useCase.execute('row-1')).toBe('synced');
    expect(calendar.upsertEvent).not.toHaveBeenCalled();
    expect(events.markSynced).toHaveBeenCalledWith(
      expect.objectContaining({
        location: {
          connectionId: null,
          professionalId: null,
          externalCalendarId: null,
          externalEventId: null,
        },
      }),
    );
  });

  it('parks the row while the calendar waits for a new consent', async () => {
    register(
      connection('conn-1', 'pro-1', CalendarConnectionStatus.REAUTH_REQUIRED),
    );

    expect(await useCase.execute('row-1')).toBe('parked');
    expect(events.park).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'row-1', connectionId: 'conn-1' }),
    );
    expect(calendar.upsertEvent).not.toHaveBeenCalled();
  });

  it('asks for a new consent and parks the row when Google revokes the access', async () => {
    calendar.upsertEvent.mockRejectedValue(
      new CalendarAuthorizationRevokedError(),
    );

    expect(await useCase.execute('row-1')).toBe('parked');
    const saved = connections.save.mock.calls[0][0];
    expect(saved.status).toBe(CalendarConnectionStatus.REAUTH_REQUIRED);
    expect(saved.lastErrorCode).toBe('CALENDAR_AUTHORIZATION_REVOKED');
    expect(events.park).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'row-1',
        connectionId: 'conn-1',
        errorCode: 'CALENDAR_AUTHORIZATION_REVOKED',
      }),
    );
    expect(events.recordFailure).not.toHaveBeenCalled();
  });

  it('retries later with backoff when Google is unavailable', async () => {
    calendar.upsertEvent.mockRejectedValue(
      new CalendarProviderUnavailableError('http_503'),
    );

    expect(await useCase.execute('row-1')).toBe('retry');
    expect(events.recordFailure).toHaveBeenCalledWith({
      id: 'row-1',
      errorCode: 'CALENDAR_PROVIDER_UNAVAILABLE',
      nextAttemptAt: new Date(NOW.getTime() + CALENDAR_SYNC_BACKOFF_BASE_MS),
    });
    expect(events.markSynced).not.toHaveBeenCalled();
    expect(connections.save).not.toHaveBeenCalled();
  });

  it('waits longer after each failed attempt', async () => {
    events.findById.mockResolvedValue(row({ attemptCount: 2 }));
    calendar.upsertEvent.mockRejectedValue(
      new CalendarProviderUnavailableError('http_503'),
    );

    await useCase.execute('row-1');

    expect(events.recordFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        nextAttemptAt: new Date(
          NOW.getTime() + CALENDAR_SYNC_BACKOFF_BASE_MS * 4,
        ),
      }),
    );
  });

  it('retries on an unexpected error without losing the row', async () => {
    views.findById.mockRejectedValue(new Error('connection reset'));

    expect(await useCase.execute('row-1')).toBe('retry');
    expect(events.recordFailure).toHaveBeenCalledWith(
      expect.objectContaining({ errorCode: 'UNEXPECTED_ERROR' }),
    );
  });

  it('finishes the row when the appointment no longer exists', async () => {
    views.findById.mockResolvedValue(null);

    expect(await useCase.execute('row-1')).toBe('synced');
    expect(calendar.upsertEvent).not.toHaveBeenCalled();
  });
});
