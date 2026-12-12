import { CalendarConnection } from '../entities/calendar-connection.entity';

export type CalendarEventStatus = 'confirmed' | 'tentative';

// What the external calendar should hold for one appointment. Built by a pure
// domain function, so the provider adapter only translates it.
export interface CalendarEventDraft {
  // Stable id derived from the appointment: inserting twice can never duplicate.
  eventId: string;
  summary: string;
  description: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  status: CalendarEventStatus;
  privateProperties: Record<string, string>;
}

export interface ExternalEventRef {
  calendarId: string;
  eventId: string;
}

export interface ExternalCalendarPort {
  // Creates the event, or updates it when it already exists.
  upsertEvent(
    connection: CalendarConnection,
    draft: CalendarEventDraft,
  ): Promise<ExternalEventRef>;
  // Idempotent: an event that is already gone counts as cancelled.
  cancelEvent(
    connection: CalendarConnection,
    ref: ExternalEventRef,
  ): Promise<void>;
}

export const EXTERNAL_CALENDAR_PORT = 'ExternalCalendarPort';
