import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';
import { CalendarProvider } from '@domain/calendar-sync/value-objects/calendar-provider.vo';
import { CalendarConnectionSchema } from '../schema/calendar-sync.schema';

export class CalendarConnectionMapper {
  static toDomain(row: CalendarConnectionSchema): CalendarConnection {
    return new CalendarConnection({
      id: row.id,
      tenantId: row.tenantId,
      professionalId: row.professionalId,
      provider: row.provider as CalendarProvider,
      accountEmail: row.accountEmail,
      calendarId: row.calendarId,
      credential: {
        ciphertext: row.sealedCredential,
        keyVersion: row.credentialKeyVersion,
      },
      status: row.status as CalendarConnectionStatus,
      connectedByUserId: row.connectedByUserId,
      connectedAt: row.connectedAt,
      revokedAt: row.revokedAt,
      lastErrorCode: row.lastErrorCode,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }
}
