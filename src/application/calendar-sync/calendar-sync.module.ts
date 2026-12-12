import { Module } from '@nestjs/common';

import { CalendarSyncPublisher } from './services/calendar-sync.publisher';
import { BackfillProfessionalCalendarUseCase } from './use-cases/backfill-professional-calendar.use-case';
import { CompleteProfessionalCalendarConnectionUseCase } from './use-cases/complete-professional-calendar-connection.use-case';
import { DispatchCalendarSyncUseCase } from './use-cases/dispatch-calendar-sync.use-case';
import { DisconnectProfessionalCalendarConnectionUseCase } from './use-cases/disconnect-professional-calendar-connection.use-case';
import { GetProfessionalCalendarConnectionUseCase } from './use-cases/get-professional-calendar-connection.use-case';
import { ReconcileAppointmentCalendarEventUseCase } from './use-cases/reconcile-appointment-calendar-event.use-case';
import { StartProfessionalCalendarConnectionUseCase } from './use-cases/start-professional-calendar-connection.use-case';

const providers = [
  CalendarSyncPublisher,
  StartProfessionalCalendarConnectionUseCase,
  CompleteProfessionalCalendarConnectionUseCase,
  DisconnectProfessionalCalendarConnectionUseCase,
  GetProfessionalCalendarConnectionUseCase,
  BackfillProfessionalCalendarUseCase,
  DispatchCalendarSyncUseCase,
  ReconcileAppointmentCalendarEventUseCase,
];

@Module({
  providers,
  exports: providers,
})
export class CalendarSyncModule {}
