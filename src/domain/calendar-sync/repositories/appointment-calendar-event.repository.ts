import { AppointmentCalendarEvent } from '../entities/appointment-calendar-event.entity';

export interface CalendarEventLocation {
  connectionId: string | null;
  professionalId: string | null;
  externalCalendarId: string | null;
  externalEventId: string | null;
}

export interface AppointmentCalendarEventRepository {
  findById(id: string): Promise<AppointmentCalendarEvent | null>;
  findByAppointmentId(
    appointmentId: string,
  ): Promise<AppointmentCalendarEvent | null>;
  // Raises the requested version of the appointment's row (creating it first
  // when needed) and makes it due now. Meant to run in the appointment's
  // transaction.
  requestSync(input: {
    appointmentId: string;
    now: Date;
  }): Promise<AppointmentCalendarEvent>;
  // Reserves due rows for one worker pass across every tenant, fairly spread.
  // Reserved rows are not handed out again until the lease expires.
  claimDueUnscoped(
    now: Date,
    limit: number,
    leaseUntil: Date,
  ): Promise<AppointmentCalendarEvent[]>;
  // Records that the calendar now reflects `version` and where the event lives.
  markSynced(input: {
    id: string;
    version: number;
    location: CalendarEventLocation;
    now: Date;
  }): Promise<void>;
  recordFailure(input: {
    id: string;
    errorCode: string;
    nextAttemptAt: Date;
  }): Promise<void>;
  // Stops retrying until the owner reconnects the calendar. Remembers the
  // connection so reconnecting finds the rows that were waiting for it.
  park(input: {
    id: string;
    connectionId: string;
    errorCode: string;
    now: Date;
  }): Promise<void>;
  // Makes every parked row of a connection due again.
  unparkByConnection(connectionId: string, now: Date): Promise<number>;
}

export const APPOINTMENT_CALENDAR_EVENT_REPOSITORY =
  'AppointmentCalendarEventRepository';
