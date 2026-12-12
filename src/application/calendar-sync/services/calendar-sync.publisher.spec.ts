import { PlanEntitlements } from '@application/subscriptions/services/plan-entitlements.service';
import {
  Appointment,
  AppointmentStatus,
} from '@domain/appointments/entities/appointment.entity';
import { AppointmentCalendarEvent } from '@domain/calendar-sync/entities/appointment-calendar-event.entity';
import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import { AppointmentCalendarEventRepository } from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import { CalendarConnectionRepository } from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';
import { ClockPort } from '@domain/common/ports/clock.port';
import { Currency } from '@domain/common/value-objects/currency.vo';
import { Money } from '@domain/common/value-objects/money.vo';
import {
  DEFAULT_PLAN_CONFIG,
  PlanConfig,
} from '@domain/subscriptions/value-objects/plan-config.vo';

import { CalendarSyncPublisher } from './calendar-sync.publisher';

const NOW = new Date('2026-12-05T12:00:00.000Z');

const appointment = new Appointment({
  id: 'appt-1',
  tenantId: 'tenant-1',
  branchId: 'branch-1',
  clientId: 'client-1',
  professionalId: 'pro-1',
  serviceId: 'service-1',
  startsAt: new Date('2026-12-10T14:00:00.000Z'),
  endsAt: new Date('2026-12-10T14:30:00.000Z'),
  status: AppointmentStatus.CONFIRMED,
  price: Money.of('150.00', Currency.BOB),
});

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
  connectedAt: NOW,
});

const existingRow = new AppointmentCalendarEvent({
  id: 'row-1',
  tenantId: 'tenant-1',
  appointmentId: 'appt-1',
  connectionId: 'conn-1',
  professionalId: 'pro-1',
  externalCalendarId: 'primary',
  externalEventId: 'abc',
  requestedVersion: 1,
  syncedVersion: 1,
  attemptCount: 0,
  nextAttemptAt: NOW,
  leaseUntil: null,
  parkedAt: null,
  lastErrorCode: null,
  syncedAt: NOW,
});

describe('CalendarSyncPublisher', () => {
  let events: jest.Mocked<
    Pick<
      AppointmentCalendarEventRepository,
      'findByAppointmentId' | 'requestSync'
    >
  >;
  let connections: jest.Mocked<
    Pick<CalendarConnectionRepository, 'findCurrentByProfessional'>
  >;
  let entitlements: jest.Mocked<Pick<PlanEntitlements, 'effectiveConfig'>>;
  let publisher: CalendarSyncPublisher;

  const planWith = (calendarSync: boolean): PlanConfig => ({
    ...DEFAULT_PLAN_CONFIG,
    features: { ...DEFAULT_PLAN_CONFIG.features, calendarSync },
  });

  beforeEach(() => {
    events = {
      findByAppointmentId: jest.fn().mockResolvedValue(null),
      requestSync: jest.fn().mockResolvedValue(existingRow),
    };
    connections = {
      findCurrentByProfessional: jest.fn().mockResolvedValue(connection),
    };
    entitlements = {
      effectiveConfig: jest.fn().mockResolvedValue(planWith(true)),
    };
    publisher = new CalendarSyncPublisher(
      events as unknown as AppointmentCalendarEventRepository,
      connections as unknown as CalendarConnectionRepository,
      { now: () => NOW } as ClockPort,
      entitlements as unknown as PlanEntitlements,
    );
  });

  it('requests a sync for an appointment of a professional with a connected calendar', async () => {
    await publisher.requestSync(appointment);

    expect(events.requestSync).toHaveBeenCalledWith({
      appointmentId: 'appt-1',
      now: NOW,
    });
  });

  it('writes nothing when the professional has no calendar', async () => {
    connections.findCurrentByProfessional.mockResolvedValue(null);

    await publisher.requestSync(appointment);

    expect(events.requestSync).not.toHaveBeenCalled();
  });

  it('writes nothing when the plan does not include calendar sync', async () => {
    entitlements.effectiveConfig.mockResolvedValue(planWith(false));

    await publisher.requestSync(appointment);

    expect(events.requestSync).not.toHaveBeenCalled();
  });

  it('still tracks a calendar waiting for a new consent', async () => {
    connections.findCurrentByProfessional.mockResolvedValue(
      connection.requireReauthentication('CALENDAR_AUTHORIZATION_REVOKED'),
    );

    await publisher.requestSync(appointment);

    expect(events.requestSync).toHaveBeenCalled();
  });

  it('keeps syncing an appointment that already has a calendar row', async () => {
    events.findByAppointmentId.mockResolvedValue(existingRow);
    connections.findCurrentByProfessional.mockResolvedValue(null);
    entitlements.effectiveConfig.mockResolvedValue(planWith(false));

    await publisher.requestSync(appointment);

    expect(events.requestSync).toHaveBeenCalled();
    expect(entitlements.effectiveConfig).not.toHaveBeenCalled();
  });
});
