import { Inject, Injectable } from '@nestjs/common';

import {
  APPOINTMENT_VIEW_REPOSITORY,
  AppointmentViewRepository,
} from '@domain/appointments/repositories/appointment-view.repository';
import { ACTIVE_APPOINTMENT_STATUSES } from '@domain/appointments/entities/appointment.entity';
import { CALENDAR_BACKFILL_WINDOW_DAYS } from '@domain/calendar-sync/services/calendar-sync-limits';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import { CalendarSyncPublisher } from '../services/calendar-sync.publisher';

const DAY_MS = 24 * 60 * 60 * 1000;

// When a calendar connects, the appointments already booked for the next
// weeks have to reach it too, not only the ones booked from now on.
@Injectable()
export class BackfillProfessionalCalendarUseCase {
  constructor(
    @Inject(APPOINTMENT_VIEW_REPOSITORY)
    private readonly views: AppointmentViewRepository,
    @Inject(CLOCK_PORT) private readonly clock: ClockPort,
    private readonly publisher: CalendarSyncPublisher,
  ) {}

  async execute(professionalId: string): Promise<number> {
    const now = this.clock.now();
    const until = new Date(
      now.getTime() + CALENDAR_BACKFILL_WINDOW_DAYS * DAY_MS,
    );

    const upcoming = await this.views.findByProfessional({
      professionalId,
      statuses: ACTIVE_APPOINTMENT_STATUSES,
      from: now,
    });

    let requested = 0;
    for (const { appointment } of upcoming) {
      if (appointment.startsAt.getTime() > until.getTime()) continue;
      await this.publisher.requestSync(appointment);
      requested += 1;
    }
    return requested;
  }
}
