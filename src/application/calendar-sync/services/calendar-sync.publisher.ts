import { Inject, Injectable } from '@nestjs/common';

import { PlanEntitlements } from '@application/subscriptions/services/plan-entitlements.service';
import { Appointment } from '@domain/appointments/entities/appointment.entity';
import {
  APPOINTMENT_CALENDAR_EVENT_REPOSITORY,
  AppointmentCalendarEventRepository,
} from '@domain/calendar-sync/repositories/appointment-calendar-event.repository';
import {
  CALENDAR_CONNECTION_REPOSITORY,
  CalendarConnectionRepository,
} from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import { PlanFeature } from '@domain/subscriptions/value-objects/plan-config.vo';

// The only thing appointment use cases know about calendars: "this appointment
// changed". It writes a row in the same transaction and never calls the provider,
// so a Google outage can never fail a booking or reach the agent's tool results.
@Injectable()
export class CalendarSyncPublisher {
  constructor(
    @Inject(APPOINTMENT_CALENDAR_EVENT_REPOSITORY)
    private readonly events: AppointmentCalendarEventRepository,
    @Inject(CALENDAR_CONNECTION_REPOSITORY)
    private readonly connections: CalendarConnectionRepository,
    @Inject(CLOCK_PORT) private readonly clock: ClockPort,
    private readonly entitlements: PlanEntitlements,
  ) {}

  async requestSync(appointment: Appointment): Promise<void> {
    // An appointment that already has a calendar row keeps syncing even if the
    // professional changed or the plan lapsed, so an old event is never left behind.
    const existing = await this.events.findByAppointmentId(appointment.id);
    if (!existing && !(await this.shouldTrack(appointment))) return;

    await this.events.requestSync({
      appointmentId: appointment.id,
      now: this.clock.now(),
    });
  }

  private async shouldTrack(appointment: Appointment): Promise<boolean> {
    const plan = await this.entitlements.effectiveConfig();
    if (!plan.features[PlanFeature.CALENDAR_SYNC]) return false;

    // A connection waiting for a new consent still counts: the row is parked
    // until the owner reconnects instead of being forgotten.
    const connection = await this.connections.findCurrentByProfessional(
      appointment.professionalId,
    );
    return connection !== null;
  }
}
