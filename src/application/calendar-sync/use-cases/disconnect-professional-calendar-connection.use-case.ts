import { Inject, Injectable } from '@nestjs/common';

import { AuditRecorder } from '@application/audit/services/audit-recorder.service';
import { AuditAction } from '@domain/audit/entities/audit-log.entity';
import { CalendarConnectionNotFoundError } from '@domain/calendar-sync/exceptions/calendar-sync.exceptions';
import {
  CALENDAR_AUTHORIZATION_PORT,
  CalendarAuthorizationPort,
} from '@domain/calendar-sync/ports/calendar-authorization.port';
import {
  CALENDAR_CONNECTION_REPOSITORY,
  CalendarConnectionRepository,
} from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { CLOCK_PORT, ClockPort } from '@domain/common/ports/clock.port';
import { ProfessionalNotFoundError } from '@domain/professionals/exceptions/professional.exceptions';
import {
  PROFESSIONAL_REPOSITORY,
  ProfessionalRepository,
} from '@domain/professionals/repositories/professional.repository';

// Nothing is deleted: the connection moves to revoked and stays as history.
// Events already written stay in the doctor's calendar.
@Injectable()
export class DisconnectProfessionalCalendarConnectionUseCase {
  constructor(
    @Inject(PROFESSIONAL_REPOSITORY)
    private readonly professionals: ProfessionalRepository,
    @Inject(CALENDAR_CONNECTION_REPOSITORY)
    private readonly connections: CalendarConnectionRepository,
    @Inject(CALENDAR_AUTHORIZATION_PORT)
    private readonly authorization: CalendarAuthorizationPort,
    @Inject(CLOCK_PORT) private readonly clock: ClockPort,
    private readonly audit: AuditRecorder,
  ) {}

  async execute(professionalId: string): Promise<void> {
    const professional = await this.professionals.findById(professionalId);
    if (!professional) throw new ProfessionalNotFoundError(professionalId);

    const connection =
      await this.connections.findCurrentByProfessional(professionalId);
    if (!connection) throw new CalendarConnectionNotFoundError(professionalId);

    await this.connections.save(connection.revoke(this.clock.now()));
    await this.authorization.revoke(connection);

    await this.audit.record({
      action: AuditAction.PROFESSIONAL_CALENDAR_DISCONNECTED,
      entity: 'professional',
      entityId: professionalId,
      before: { accountEmail: connection.accountEmail },
      after: null,
    });
  }
}
