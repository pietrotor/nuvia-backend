import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { ProfessionalCalendarConnectionView } from '@application/calendar-sync/dto/professional-calendar-connection-view';
import { CalendarConnectionStatus } from '@domain/calendar-sync/value-objects/calendar-connection-status.vo';

export class ProfessionalCalendarConnectionResponseDto {
  @ApiProperty()
  connected: boolean;

  @ApiPropertyOptional({
    enum: CalendarConnectionStatus,
    nullable: true,
    description:
      'active: events are being written. reauth_required: Google no longer accepts the saved access, the owner must connect again.',
  })
  status: CalendarConnectionStatus | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  accountEmail: string | null;

  @ApiPropertyOptional({ nullable: true, type: Date })
  connectedAt: Date | null;

  @ApiPropertyOptional({ nullable: true, type: String })
  lastErrorCode: string | null;

  static from(
    view: ProfessionalCalendarConnectionView,
  ): ProfessionalCalendarConnectionResponseDto {
    return {
      connected: view.connected,
      status: view.status,
      accountEmail: view.accountEmail,
      connectedAt: view.connectedAt,
      lastErrorCode: view.lastErrorCode,
    };
  }
}

export class StartCalendarConnectionResponseDto {
  @ApiProperty({
    description:
      'Google consent URL. The panel sends the browser there; Google comes back to the public callback.',
  })
  authorizationUrl: string;
}
