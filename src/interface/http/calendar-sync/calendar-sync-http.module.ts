import { Module } from '@nestjs/common';

import { CalendarSyncModule } from '@application/calendar-sync/calendar-sync.module';
import { GoogleCalendarCallbackController } from './google-calendar-callback.controller';
import { ProfessionalCalendarConnectionController } from './professional-calendar-connection.controller';

@Module({
  imports: [CalendarSyncModule],
  controllers: [
    ProfessionalCalendarConnectionController,
    GoogleCalendarCallbackController,
  ],
})
export class CalendarSyncHttpModule {}
