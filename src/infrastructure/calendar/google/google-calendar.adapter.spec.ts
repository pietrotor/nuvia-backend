import { randomBytes } from 'crypto';

import { ConfigService } from '@nestjs/config';
import { calendar_v3 } from '@googleapis/calendar';

import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import {
  CalendarAuthorizationRevokedError,
  CalendarProviderUnavailableError,
} from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import { CalendarEventDraft } from '@domain/calendar-sync/ports/external-calendar.port';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';

import { AesGcmCredentialCipher } from '../../crypto/aes-gcm-credential-cipher';
import { GoogleCalendarAdapter } from './google-calendar.adapter';
import { GoogleOAuthClientFactory } from './google-oauth-client.factory';

const config = new ConfigService({
  CALENDAR_CREDENTIALS_KEY: randomBytes(32).toString('base64'),
});

const connection = new CalendarConnection({
  id: 'conn-1',
  tenantId: 'tenant-1',
  professionalId: 'pro-1',
  provider: CalendarProvider.GOOGLE,
  accountEmail: 'doctor@gmail.com',
  calendarId: 'primary',
  credential: { ciphertext: 'unused', keyVersion: 1 },
  status: CalendarConnectionStatus.ACTIVE,
  connectedByUserId: null,
  connectedAt: new Date('2026-11-01T00:00:00.000Z'),
});

const draft: CalendarEventDraft = {
  eventId: 'abc123',
  summary: 'Consulta - Ana',
  description: 'detalle',
  startsAt: new Date('2026-12-10T14:00:00.000Z'),
  endsAt: new Date('2026-12-10T14:30:00.000Z'),
  timeZone: 'America/La_Paz',
  status: 'confirmed',
  privateProperties: { nuviAppointmentId: 'appt-1' },
};

const httpError = (status: number) => ({ code: status, response: { status } });

class TestableAdapter extends GoogleCalendarAdapter {
  constructor(
    private readonly fake: Pick<
      calendar_v3.Resource$Events,
      'insert' | 'patch'
    >,
  ) {
    super(
      new GoogleOAuthClientFactory(config),
      new AesGcmCredentialCipher(config),
    );
  }

  protected override eventsFor(): calendar_v3.Resource$Events {
    return this.fake as unknown as calendar_v3.Resource$Events;
  }
}

describe('GoogleCalendarAdapter', () => {
  let events: { insert: jest.Mock; patch: jest.Mock };
  let adapter: TestableAdapter;

  beforeEach(() => {
    events = {
      insert: jest.fn().mockResolvedValue({}),
      patch: jest.fn().mockResolvedValue({}),
    };
    adapter = new TestableAdapter(events as never);
  });

  describe('upsertEvent', () => {
    it('inserts the event with the id derived from the appointment', async () => {
      const ref = await adapter.upsertEvent(connection, draft);

      expect(ref).toEqual({ calendarId: 'primary', eventId: 'abc123' });
      expect(events.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          calendarId: 'primary',
          sendUpdates: 'none',
          requestBody: expect.objectContaining({
            id: 'abc123',
            summary: 'Consulta - Ana',
            status: 'confirmed',
            start: {
              dateTime: '2026-12-10T14:00:00.000Z',
              timeZone: 'America/La_Paz',
            },
            extendedProperties: { private: { nuviAppointmentId: 'appt-1' } },
          }),
        }),
      );
    });

    it('never invites guests', async () => {
      await adapter.upsertEvent(connection, draft);

      expect(events.insert.mock.calls[0][0].requestBody).not.toHaveProperty(
        'attendees',
      );
    });

    it('updates the event instead of duplicating it when the id already exists', async () => {
      events.insert.mockRejectedValue(httpError(409));

      await adapter.upsertEvent(connection, draft);

      expect(events.patch).toHaveBeenCalledWith(
        expect.objectContaining({ eventId: 'abc123', sendUpdates: 'none' }),
      );
    });

    it('respects an event the owner deleted from the calendar', async () => {
      events.insert.mockRejectedValue(httpError(409));
      events.patch.mockRejectedValue(httpError(404));

      await expect(adapter.upsertEvent(connection, draft)).resolves.toEqual({
        calendarId: 'primary',
        eventId: 'abc123',
      });
    });

    it('reports a revoked access', async () => {
      events.insert.mockRejectedValue({
        message: 'invalid_grant',
        response: { status: 400, data: { error: 'invalid_grant' } },
      });

      await expect(
        adapter.upsertEvent(connection, draft),
      ).rejects.toBeInstanceOf(CalendarAuthorizationRevokedError);
    });

    it('reports a temporary failure so the worker retries', async () => {
      events.insert.mockRejectedValue(httpError(503));

      await expect(
        adapter.upsertEvent(connection, draft),
      ).rejects.toBeInstanceOf(CalendarProviderUnavailableError);
    });
  });

  describe('cancelEvent', () => {
    const ref = { calendarId: 'primary', eventId: 'abc123' };

    it('marks the event as cancelled', async () => {
      await adapter.cancelEvent(connection, ref);

      expect(events.patch).toHaveBeenCalledWith(
        expect.objectContaining({
          eventId: 'abc123',
          requestBody: { status: 'cancelled' },
        }),
      );
    });

    it('counts an event that is already gone as cancelled', async () => {
      events.patch.mockRejectedValue(httpError(410));

      await expect(
        adapter.cancelEvent(connection, ref),
      ).resolves.toBeUndefined();
    });

    it('reports a temporary failure so the worker retries', async () => {
      events.patch.mockRejectedValue(httpError(429));

      await expect(adapter.cancelEvent(connection, ref)).rejects.toBeInstanceOf(
        CalendarProviderUnavailableError,
      );
    });
  });
});
