import { CalendarConnection } from '@domain/calendar-sync/entities/calendar-connection.entity';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';

export interface ProfessionalCalendarConnectionView {
  connected: boolean;
  status: CalendarConnectionStatus | null;
  accountEmail: string | null;
  connectedAt: Date | null;
  lastErrorCode: string | null;
}

export const NOT_CONNECTED_VIEW: ProfessionalCalendarConnectionView = {
  connected: false,
  status: null,
  accountEmail: null,
  connectedAt: null,
  lastErrorCode: null,
};

// Never carries the credential: the view is what leaves the application layer.
export function toCalendarConnectionView(
  connection: CalendarConnection | null,
): ProfessionalCalendarConnectionView {
  if (!connection) return NOT_CONNECTED_VIEW;
  return {
    connected: true,
    status: connection.status,
    accountEmail: connection.accountEmail,
    connectedAt: connection.connectedAt,
    lastErrorCode: connection.lastErrorCode,
  };
}
