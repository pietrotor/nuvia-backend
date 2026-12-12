import { Inject, Injectable } from '@nestjs/common';

import {
  CALENDAR_CONNECTION_REPOSITORY,
  CalendarConnectionRepository,
} from '@domain/calendar-sync/repositories/calendar-connection.repository';
import { ProfessionalNotFoundError } from '@domain/professionals/exceptions/professional.exceptions';
import {
  PROFESSIONAL_REPOSITORY,
  ProfessionalRepository,
} from '@domain/professionals/repositories/professional.repository';
import {
  ProfessionalCalendarConnectionView,
  toCalendarConnectionView,
} from '../dto/professional-calendar-connection-view';

@Injectable()
export class GetProfessionalCalendarConnectionUseCase {
  constructor(
    @Inject(PROFESSIONAL_REPOSITORY)
    private readonly professionals: ProfessionalRepository,
    @Inject(CALENDAR_CONNECTION_REPOSITORY)
    private readonly connections: CalendarConnectionRepository,
  ) {}

  async execute(
    professionalId: string,
  ): Promise<ProfessionalCalendarConnectionView> {
    const professional = await this.professionals.findById(professionalId);
    if (!professional) throw new ProfessionalNotFoundError(professionalId);

    return toCalendarConnectionView(
      await this.connections.findCurrentByProfessional(professionalId),
    );
  }
}
