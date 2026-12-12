import { Inject, Injectable } from '@nestjs/common';

import {
  APPOINTMENT_CALENDAR_EVENT_REPOSITORY,
  AppointmentCalendarEventRepository,
} from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import {
  CALENDAR_SYNC_BATCH_SIZE,
  CALENDAR_SYNC_LEASE_MS,
} from '@domain/calendar-sync/services/calendar-sync-limits';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';

export interface DueCalendarSync {
  tenantId: string;
  eventId: string;
  requestedVersion: number;
  attemptCount: number;
}

@Injectable()
export class DispatchCalendarSyncUseCase {
  constructor(
    @Inject(APPOINTMENT_CALENDAR_EVENT_REPOSITORY)
    private readonly events: AppointmentCalendarEventRepository,
    @Inject(CLOCK_PORT) private readonly clock: ClockPort,
  ) {}

  // Reserves what is due across every tenant, spread fairly. A reserved row is
  // not handed out again until its lease runs out, so a slow worker or a crash
  // can neither duplicate nor lose the work.
  async execute(): Promise<DueCalendarSync[]> {
    const now = this.clock.now();
    const due = await this.events.claimDueUnscoped(
      now,
      CALENDAR_SYNC_BATCH_SIZE,
      new Date(now.getTime() + CALENDAR_SYNC_LEASE_MS),
    );
    return due.map((row) => ({
      tenantId: row.tenantId,
      eventId: row.id,
      requestedVersion: row.requestedVersion,
      attemptCount: row.attemptCount,
    }));
  }
}
