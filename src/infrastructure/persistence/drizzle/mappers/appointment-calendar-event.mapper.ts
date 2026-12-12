import { AppointmentCalendarEvent } from '@domain/calendar-sync/entities/appointment-calendar-event.entity';
import { AppointmentCalendarEventSchema } from '../schema/calendar-sync.schema';

export class AppointmentCalendarEventMapper {
  static toDomain(
    row: AppointmentCalendarEventSchema,
  ): AppointmentCalendarEvent {
    return new AppointmentCalendarEvent({
      id: row.id,
      tenantId: row.tenantId,
      appointmentId: row.appointmentId,
      connectionId: row.connectionId,
      professionalId: row.professionalId,
      externalCalendarId: row.externalCalendarId,
      externalEventId: row.externalEventId,
      requestedVersion: row.requestedVersion,
      syncedVersion: row.syncedVersion,
      attemptCount: row.attemptCount,
      nextAttemptAt: row.nextAttemptAt,
      leaseUntil: row.leaseUntil,
      parkedAt: row.parkedAt,
      lastErrorCode: row.lastErrorCode,
      syncedAt: row.syncedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }
}
