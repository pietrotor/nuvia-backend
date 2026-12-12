import { AppointmentCalendarEvent } from '@domain/calendar-sync/entities/appointment-calendar-event.entity';
import { AppointmentCalendarEventRepository } from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import {
  CALENDAR_SYNC_BATCH_SIZE,
  CALENDAR_SYNC_LEASE_MS,
} from '@domain/calendar-sync/services/calendar-sync-limits';
import { ClockPort } from '@domain/common/ports/clock.port';

import { DispatchCalendarSyncUseCase } from './dispatch-calendar-sync.use-case';

const NOW = new Date('2026-12-05T12:00:00.000Z');

describe('DispatchCalendarSyncUseCase', () => {
  it('reserves the due rows with a lease and returns what the worker needs', async () => {
    const claim = jest.fn().mockResolvedValue([
      new AppointmentCalendarEvent({
        id: 'row-1',
        tenantId: 'tenant-1',
        appointmentId: 'appt-1',
        connectionId: null,
        professionalId: null,
        externalCalendarId: null,
        externalEventId: null,
        requestedVersion: 3,
        syncedVersion: 1,
        attemptCount: 2,
        nextAttemptAt: NOW,
        leaseUntil: null,
        parkedAt: null,
        lastErrorCode: null,
        syncedAt: null,
      }),
    ]);
    const useCase = new DispatchCalendarSyncUseCase(
      {
        claimDueUnscoped: claim,
      } as unknown as AppointmentCalendarEventRepository,
      { now: () => NOW } as ClockPort,
    );

    const due = await useCase.execute();

    expect(claim).toHaveBeenCalledWith(
      NOW,
      CALENDAR_SYNC_BATCH_SIZE,
      new Date(NOW.getTime() + CALENDAR_SYNC_LEASE_MS),
    );
    expect(due).toEqual([
      {
        tenantId: 'tenant-1',
        eventId: 'row-1',
        requestedVersion: 3,
        attemptCount: 2,
      },
    ]);
  });

  it('returns nothing when no row is due', async () => {
    const useCase = new DispatchCalendarSyncUseCase(
      {
        claimDueUnscoped: jest.fn().mockResolvedValue([]),
      } as unknown as AppointmentCalendarEventRepository,
      { now: () => NOW } as ClockPort,
    );

    expect(await useCase.execute()).toEqual([]);
  });
});
