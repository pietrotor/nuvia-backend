import { Injectable } from '@nestjs/common';
import { calendar, calendar_v3 } from '@googleapis/calendar';

import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import {
  CalendarEventDraft,
  ExternalCalendarPort,
  ExternalEventRef,
} from '@domain/calendar-sync/ports/external-calendar.port';

import { AesGcmCredentialCipher } from '../../crypto/aes-gcm-credential-cipher';
import { credentialAssociatedData } from './google-calendar-authorization.adapter';
import {
  isGoogleEventAlreadyExists,
  isGoogleEventMissing,
  mapGoogleError,
} from './google-calendar-error.mapper';
import { GoogleOAuthClientFactory } from './google-oauth-client.factory';

// Guests would make Google email them, and clients are reached over WhatsApp.
const NO_NOTIFICATIONS = 'none';

@Injectable()
export class GoogleCalendarAdapter implements ExternalCalendarPort {
  constructor(
    private readonly clients: GoogleOAuthClientFactory,
    private readonly cipher: AesGcmCredentialCipher,
  ) {}

  async upsertEvent(
    connection: CalendarConnection,
    draft: CalendarEventDraft,
  ): Promise<ExternalEventRef> {
    const events = this.eventsFor(connection);
    const ref = { calendarId: connection.calendarId, eventId: draft.eventId };
    const body = toGoogleEvent(draft);

    try {
      try {
        await events.insert({
          calendarId: ref.calendarId,
          sendUpdates: NO_NOTIFICATIONS,
          requestBody: { id: draft.eventId, ...body },
        });
      } catch (error) {
        if (!isGoogleEventAlreadyExists(error)) throw error;
        // The id is derived from the appointment, so a repeat means it is ours.
        await events.patch({
          calendarId: ref.calendarId,
          eventId: draft.eventId,
          sendUpdates: NO_NOTIFICATIONS,
          requestBody: body,
        });
      }
    } catch (error) {
      // Gone for good: the owner deleted it from the calendar. Sync is one way,
      // so that choice is respected and the appointment stays as it is.
      if (isGoogleEventMissing(error)) return ref;
      throw mapGoogleError(error);
    }
    return ref;
  }

  async cancelEvent(
    connection: CalendarConnection,
    ref: ExternalEventRef,
  ): Promise<void> {
    try {
      await this.eventsFor(connection).patch({
        calendarId: ref.calendarId,
        eventId: ref.eventId,
        sendUpdates: NO_NOTIFICATIONS,
        requestBody: { status: 'cancelled' },
      });
    } catch (error) {
      // Already deleted by the owner counts as cancelled.
      if (isGoogleEventMissing(error)) return;
      throw mapGoogleError(error);
    }
  }

  // Overridable seam: tests replace it with a fake client.
  protected eventsFor(
    connection: CalendarConnection,
  ): calendar_v3.Resource$Events {
    const auth = this.clients.create();
    auth.setCredentials({
      refresh_token: this.cipher.open(
        connection.credential,
        credentialAssociatedData(
          connection.tenantId,
          connection.professionalId,
        ),
      ),
    });
    return calendar({ version: 'v3', auth: auth as never }).events;
  }
}

export function toGoogleEvent(
  draft: CalendarEventDraft,
): calendar_v3.Schema$Event {
  return {
    summary: draft.summary,
    description: draft.description,
    status: draft.status,
    start: {
      dateTime: draft.startsAt.toISOString(),
      timeZone: draft.timeZone,
    },
    end: { dateTime: draft.endsAt.toISOString(), timeZone: draft.timeZone },
    extendedProperties: { private: draft.privateProperties },
  };
}
